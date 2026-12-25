<script setup lang="ts">
/**
 * MiddleHouseholdView: one question a visitor can answer in a minute.
 *
 * Pick where you live, guess what the household in the middle there has, see the
 * published figure with its margin. Region is the smallest place ONS publishes, and
 * the only thing asked. Neither the place nor the guess is stored, sent or put in the
 * address.
 *
 * Route: /tools/middle-household
 */
import { computed, nextTick, ref, useTemplateRef } from "vue"
import gdhi from "../../public/data/gdhi-by-region.json"
import NextQuestion from "@/components/NextQuestion.vue"
import SourceCitation from "@/components/SourceCitation.vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import { WAS_ACCREDITATION_LOSS, WAS_PENSION_CORRECTION } from "@/constants/wasCaveat"
import {
  comparedWithBritain,
  GREAT_BRITAIN,
  PLACES,
  REGIONAL_WEALTH_SOURCES,
  type PlaceWealth,
} from "@/utils/regionalWealth"

const PAGE_URL = `${SITE_URL}/tools/middle-household`

usePageMeta({
  title: "The household in the middle",
  description:
    "Guess what the household in the middle has where you live, then see the ONS figure for your region. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("middle-household"),
})

/** Where each place sits on the picker: column, row, rows down, columns across. */
const TILES: readonly [
  name: string,
  column: number,
  row: number,
  down?: number,
  across?: number,
][] = [
  ["Northern Ireland", 1, 1],
  ["Scotland", 2, 1],
  ["North East", 3, 1],
  ["North West", 2, 2],
  ["Yorkshire and the Humber", 3, 2],
  ["Wales", 1, 3],
  ["West Midlands", 2, 3],
  ["East Midlands", 3, 3],
  ["South West", 1, 4, 2],
  ["London", 2, 4],
  ["East of England", 3, 4],
  ["South East", 2, 5, 1, 2],
]

/** Right-hand end of the slider and of both charts, GBP. */
const SCALE_MAX = 1_000_000
const TICKS = ["£0", "£250k", "£500k", "£750k", "£1m"]

type Step = "place" | "guess" | "answer" | "uncovered"
const step = ref<Step>("place")
const place = ref<PlaceWealth>(GREAT_BRITAIN)
/** Null until the visitor moves the slider, so the page never suggests a number. */
const guess = ref<number | null>(null)
/** False for the first frame of the answer, so the dot can travel from the guess. */
const arrived = ref(false)
const heading = useTemplateRef<HTMLElement>("heading")

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`
const along = (value: number) => `${Math.min(100, (value / SCALE_MAX) * 100)}%`
const span = (from: number, to: number) => ({
  left: along(from),
  width: `${((to - from) / SCALE_MAX) * 100}%`,
})
/** A label starts at its mark, or ends at it on the right-hand half. */
const labelAt = (value: number) =>
  value > SCALE_MAX / 2 ? { right: `${100 - (value / SCALE_MAX) * 100}%` } : { left: along(value) }

/** Show a step from its top, and move focus there for keyboard and screen reader users. */
async function show(next: Step) {
  step.value = next
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

function choose(name: string) {
  guess.value = null
  const found = PLACES.find((candidate) => candidate.name === name)
  if (found) place.value = found
  void show(found ? "guess" : "uncovered")
}

/** On click as well as input: tapping the handle where it rests is a guess too. */
function takeGuess(event: Event) {
  guess.value = Number((event.target as HTMLInputElement).value)
}

async function reveal() {
  arrived.value = false
  copied.value = ""
  await show("answer")
  requestAnimationFrame(() => requestAnimationFrame(() => (arrived.value = true)))
}

const score = computed(() => {
  if (guess.value === null) return "You did not guess."
  const { median, low, high } = place.value
  if (guess.value >= low && guess.value <= high) {
    return `You guessed ${pounds(guess.value)}. That is inside the survey's margin.`
  }
  const gap = guess.value - median
  return `You guessed ${pounds(guess.value)}. That is ${pounds(Math.abs(gap))} too ${gap > 0 ? "high" : "low"}.`
})

const verdict = computed(() => {
  const { inText, median } = place.value
  const result = comparedWithBritain(place.value)
  if (result === "unclear") {
    return `The two margins overlap, so these figures do not show whether the middle household in ${inText} has more or less than Great Britain's.`
  }
  const gap = pounds(Math.abs(median - GREAT_BRITAIN.median))
  return `The survey puts the middle household in ${inText} ${gap} ${result === "more" ? "above" : "below"} Great Britain's.`
})

const answerPicture = computed(
  () =>
    `${place.value.name}: ${pounds(place.value.median)}, margin ${pounds(place.value.low)} to ${pounds(place.value.high)}. ` +
    `Great Britain: ${pounds(GREAT_BRITAIN.median)}, margin ${pounds(GREAT_BRITAIN.low)} to ${pounds(GREAT_BRITAIN.high)}.`,
)

const copyText = computed(
  () =>
    `The household in the middle in ${place.value.inText} has ${pounds(place.value.median)} of wealth ` +
    `(95% margin ${pounds(place.value.low)} to ${pounds(place.value.high)}). ` +
    `Great Britain: ${pounds(GREAT_BRITAIN.median)}. ` +
    `ONS Wealth and Assets Survey, April 2020 to March 2022. ${PAGE_URL}`,
)

const copied = ref<"" | "Copied" | "Copying was blocked by the browser">("")
async function copyFigure() {
  try {
    await navigator.clipboard.writeText(copyText.value)
    copied.value = "Copied"
  } catch {
    copied.value = "Copying was blocked by the browser"
  }
}

/** Northern Ireland is outside the survey, so it gets a figure ONS does publish. */
const income = (region: string) => gdhi.data.find((row) => row.region === region)
const northernIreland = income("Northern Ireland")
const unitedKingdom = income("United Kingdom")
</script>

<template>
  <div class="mh">
    <section v-if="step === 'place'" aria-labelledby="mh-title">
      <h1 id="mh-title" ref="heading" tabindex="-1" class="mh-title">
        The household in the middle
      </h1>
      <p class="mh-lead">
        One question about where you live. Your answer stays on this page: it is not stored or sent.
      </p>
      <h2 class="mh-sub">Where do you live?</h2>
      <ul class="mh-map" role="list">
        <li
          v-for="[name, column, row, down = 1, across = 1] in TILES"
          :key="name"
          :style="{ gridArea: `${row} / ${column} / span ${down} / span ${across}` }"
        >
          <button type="button" class="mh-tile" @click="choose(name)">{{ name }}</button>
        </li>
      </ul>
    </section>

    <section v-else-if="step === 'guess'" aria-labelledby="mh-question">
      <p class="mh-where">
        {{ place.name }}
        <button type="button" class="mh-link" @click="show('place')">Change</button>
      </p>
      <h1 id="mh-question" ref="heading" tabindex="-1" class="mh-question">
        Line up every household in {{ place.inText }} from least wealth to most. What does the one
        in the middle have?
      </h1>
      <div class="mh-queue" aria-hidden="true">
        <i v-for="n in 21" :key="n" :class="{ 'is-middle': n === 11 }" />
      </div>
      <p class="mh-ends" aria-hidden="true"><span>least</span><span>most</span></p>
      <output class="mh-guess" for="mh-slider">{{ guess === null ? "£ ?" : pounds(guess) }}</output>
      <input
        id="mh-slider"
        class="mh-slider"
        type="range"
        min="0"
        :max="SCALE_MAX"
        step="10000"
        :value="guess ?? SCALE_MAX / 2"
        aria-label="Your guess"
        aria-describedby="mh-wealth"
        :aria-valuetext="guess === null ? 'No guess yet' : pounds(guess)"
        @input="takeGuess"
        @click="takeGuess"
      />
      <p class="mh-ends" aria-hidden="true"><span>£0</span><span>£1m</span></p>
      <button type="button" class="mh-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p id="mh-wealth" class="mh-note">
        Wealth here is property, private pensions, savings and belongings, less mortgages and other
        debts.
      </p>
    </section>

    <section v-else-if="step === 'answer'" aria-labelledby="mh-answer">
      <p class="mh-where">In the middle in {{ place.inText }}</p>
      <h1 id="mh-answer" ref="heading" tabindex="-1" class="mh-answer">
        {{ pounds(place.median) }}
      </h1>
      <p class="mh-score">{{ score }}</p>

      <div
        class="mh-chart"
        role="img"
        :aria-label="answerPicture"
        aria-describedby="mh-margins mh-caveat"
      >
        <div v-if="guess !== null" class="mh-row">
          <span class="mh-label" :style="labelAt(guess)">Your guess</span>
          <i class="mh-dot is-guess" :style="{ left: along(guess) }" />
        </div>
        <div class="mh-row">
          <span class="mh-label" :style="labelAt(place.low)">{{ place.name }}</span>
          <i class="mh-band" :style="span(place.low, place.high)" />
          <i
            class="mh-dot is-place"
            :style="{ left: along(arrived ? place.median : (guess ?? 0)) }"
          />
        </div>
        <div class="mh-row">
          <span class="mh-label" :style="labelAt(GREAT_BRITAIN.low)">
            Great Britain, {{ pounds(GREAT_BRITAIN.median) }}
          </span>
          <i class="mh-band" :style="span(GREAT_BRITAIN.low, GREAT_BRITAIN.high)" />
          <i class="mh-dot is-britain" :style="{ left: along(GREAT_BRITAIN.median) }" />
        </div>
        <div class="mh-ticks">
          <span v-for="tick in TICKS" :key="tick">{{ tick }}</span>
        </div>
      </div>
      <p id="mh-margins" class="mh-note">
        Shaded: the survey's 95% margin, {{ pounds(place.low) }} to {{ pounds(place.high) }} for
        {{ place.inText }}, from {{ place.interviewed.toLocaleString("en-GB") }} households
        interviewed.
      </p>

      <p class="mh-verdict">{{ verdict }}</p>

      <h2 class="mh-sub">And either side of the middle</h2>
      <p class="mh-body">
        One household in four in {{ place.inText }} has less than
        <strong>{{ pounds(place.p25) }}</strong
        >. One in four has more than <strong>{{ pounds(place.p75) }}</strong
        >. The bars show the half in between.
      </p>
      <div class="mh-chart" aria-hidden="true">
        <div v-for="area in [place, GREAT_BRITAIN]" :key="area.name" class="mh-row is-half">
          <span class="mh-label" :style="{ left: 0 }">
            {{ area.name }}, {{ pounds(area.p25) }} to {{ pounds(area.p75) }}
          </span>
          <i
            class="mh-half"
            :class="{ 'is-britain': area === GREAT_BRITAIN }"
            :style="span(area.p25, area.p75)"
          />
        </div>
        <div class="mh-ticks">
          <span v-for="tick in TICKS" :key="tick">{{ tick }}</span>
        </div>
      </div>
      <p class="sr-only">
        For Great Britain, one in four has less than {{ pounds(GREAT_BRITAIN.p25) }} and one in four
        has more than {{ pounds(GREAT_BRITAIN.p75) }}.
      </p>
      <p v-if="place.name === 'London'" class="mh-body">
        <a :href="REGIONAL_WEALTH_SOURCES.bulletinUrl" target="_blank" rel="noopener noreferrer"
          >ONS advises caution</a
        >
        when comparing London with other regions, because the survey reached too few of its renters.
      </p>

      <div class="mh-actions">
        <button type="button" class="mh-go is-quiet" @click="show('place')">
          Try another place
        </button>
        <button type="button" class="mh-link" @click="copyFigure">
          Copy this figure with its source
        </button>
        <span class="mh-copied" role="status">{{ copied }}</span>
      </div>
      <p class="mh-body">
        You can also
        <router-link to="/tools/wealth-calculator">see where your household fits</router-link>, or
        <router-link to="/story">walk along the whole line</router-link>.
      </p>
      <NextQuestion after="middle-household" />
      <p id="mh-caveat" class="mh-note">
        Figures are for whole households, April 2020 to March 2022. ONS publishes none for areas
        smaller than a region. The Wealth and Assets Survey {{ WAS_ACCREDITATION_LOSS }}.
        {{ WAS_PENSION_CORRECTION }}
      </p>
      <SourceCitation
        source="ONS, Total wealth in Great Britain, Table 2.8"
        :source-url="REGIONAL_WEALTH_SOURCES.quartilesUrl"
        :access-date="REGIONAL_WEALTH_SOURCES.accessed"
      />
      <SourceCitation
        source="ONS, Wealth in Great Britain, quality indicators, Table 1.1"
        :source-url="REGIONAL_WEALTH_SOURCES.marginsUrl"
        :access-date="REGIONAL_WEALTH_SOURCES.accessed"
      />
    </section>

    <section v-else aria-labelledby="mh-uncovered">
      <p class="mh-where">Northern Ireland</p>
      <h1 id="mh-uncovered" ref="heading" tabindex="-1" class="mh-question">
        This survey does not cover Northern Ireland
      </h1>
      <p class="mh-lead">
        The ONS Wealth and Assets Survey interviews households in England, Scotland and Wales only,
        so it has no household in the middle to show you.
      </p>
      <p v-if="northernIreland && unitedKingdom" class="mh-verdict">
        ONS does publish income for Northern Ireland:
        {{ pounds(northernIreland.gdhi_per_head) }} for each person in {{ northernIreland.year }},
        after taxes and benefits. The figure for the United Kingdom was
        {{ pounds(unitedKingdom.gdhi_per_head) }}.
      </p>
      <p class="mh-body">
        <router-link to="/charts/gdhi-by-region"
          >See income in every region, with its source</router-link
        >
      </p>
      <button type="button" class="mh-go is-quiet" @click="show('place')">Try another place</button>
    </section>
  </div>
</template>

<style scoped>
.mh {
  max-width: 640px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.mh :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.mh h1:focus {
  outline: none;
}

.mh-title,
.mh-question,
.mh-answer,
.mh-sub,
.mh-guess {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.1;
  color: var(--wl-ink);
}
.mh-title {
  margin: 0 0 12px;
  font-size: clamp(34px, 9vw, 48px);
}
.mh-question {
  margin: 0 0 20px;
  font-size: clamp(26px, 7vw, 36px);
}
.mh-answer {
  margin: 0 0 6px;
  font-size: clamp(54px, 16vw, 84px);
  line-height: 1;
}
.mh-sub {
  margin: 28px 0 10px;
  font-size: 24px;
}
.mh-lead,
.mh-body,
.mh-score {
  margin: 0 0 14px;
  font-size: 17px;
  line-height: 1.55;
}
.mh-where,
.mh-note {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.mh-body a {
  color: var(--wl-red);
  text-decoration: underline;
}

/* --- Picker --- */
.mh-map {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-rows: minmax(64px, auto);
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.mh-tile {
  width: 100%;
  height: 100%;
  padding: 6px;
  border: 1px solid var(--wl-rule-strong);
  border-radius: 3px;
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
}

/* --- Guess --- */
.mh-queue {
  display: flex;
  align-items: flex-end;
  gap: 4px;
  height: 46px;
}
.mh-queue i {
  flex: 1;
  height: 26px;
  border-radius: 6px 6px 0 0;
  background: var(--wl-rule-strong);
}
.mh-queue .is-middle {
  height: 46px;
  background: var(--wl-red);
}
.mh-ends {
  display: flex;
  justify-content: space-between;
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.mh-guess {
  display: block;
  margin: 18px 0 2px;
  font-size: 48px;
  text-align: center;
}
.mh-slider {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  accent-color: var(--wl-red);
  cursor: pointer;
}
.mh-go {
  width: 100%;
  min-height: 52px;
  margin: 16px 0;
  border: 1px solid var(--wl-red);
  border-radius: 3px;
  background: var(--wl-red);
  color: var(--wl-paper);
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
}
.mh-go.is-quiet {
  background: transparent;
  color: var(--wl-red);
}
.mh-link {
  min-height: 44px;
  padding: 0 10px;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 14px;
  text-decoration: underline;
  cursor: pointer;
}

/* --- Answer --- */
.mh-chart {
  margin: 20px 0 10px;
}
.mh-row {
  position: relative;
  height: 58px;
}
.mh-label {
  position: absolute;
  top: 0;
  font-size: 14px;
  line-height: 20px;
  white-space: nowrap;
  color: var(--wl-ink);
}
.mh-band {
  position: absolute;
  top: 25px;
  height: 18px;
  border-radius: 3px;
  background: var(--wl-rule-strong);
}
.mh-dot {
  position: absolute;
  top: 23px;
  width: 22px;
  height: 22px;
  margin-left: -11px;
  border: 3px solid var(--wl-paper);
  border-radius: 50%;
}
.mh-dot.is-guess {
  border-color: var(--wl-ink);
  background: var(--wl-paper);
}
.mh-dot.is-place {
  background: var(--wl-red);
  transition: left 1s cubic-bezier(0.3, 0, 0.1, 1);
}
.mh-dot.is-britain,
.mh-half.is-britain {
  background: var(--wl-ink);
}
.mh-row.is-half {
  height: 50px;
}
.mh-half {
  position: absolute;
  top: 23px;
  height: 16px;
  border-radius: 3px;
  background: var(--wl-red);
}
.mh-ticks {
  display: flex;
  justify-content: space-between;
  padding-top: 4px;
  border-top: 1px solid var(--wl-ink);
  font-size: 12px;
  color: var(--wl-ink-muted);
}
.mh-verdict {
  margin: 20px 0;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-red);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 20px;
  line-height: 1.4;
}
.mh-actions {
  margin: 20px 0 8px;
}
.mh-actions .mh-go {
  margin: 0 0 10px;
}
.mh-actions .mh-link {
  padding-left: 0;
}
.mh-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.mh-row.is-half .mh-label {
  font-size: clamp(12px, 3.6vw, 14px);
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .mh-tile:hover {
    border-color: var(--wl-red);
  }
  .mh-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
  }
  .mh-go.is-quiet:hover {
    background: var(--wl-red-soft);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mh-dot.is-place {
    transition: none;
  }
}
</style>
