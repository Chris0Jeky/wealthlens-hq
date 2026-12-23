<script setup lang="ts">
/**
 * HundredChildrenView: one question a visitor can answer in a minute.
 *
 * A hundred children stand for every child in Great Britain. Guess how many live in a
 * household with £1 million or more, then watch all hundred sort themselves by the
 * wealth of the household they live in. The guess is not stored, sent or put in the
 * address.
 *
 * Route: /tools/hundred-children
 */
import { computed, nextTick, ref, shallowRef, useTemplateRef } from "vue"
import SourceCitation from "@/components/SourceCitation.vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import { WAS_ACCREDITATION_LOSS } from "@/constants/wasCaveat"
import {
  AGE_GROUPS,
  AGE_WEALTH_SOURCE,
  CHILDREN,
  shareWithLeast,
  shareWithMost,
  WEALTH_BANDS,
  type AgeGroup,
} from "@/utils/ageByHouseholdWealth"

const PAGE_URL = `${SITE_URL}/tools/hundred-children`

usePageMeta({
  title: "A hundred children",
  description:
    "Of 100 children in Great Britain, how many live in a household with £1 million or more? Guess, then see the ONS figure. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("hundred-children"),
})

const answered = ref(false)
/** Null until the visitor chooses, so the page never suggests a number. */
const guess = ref<number | null>(null)
const group = shallowRef<AgeGroup>(CHILDREN)
const heading = useTemplateRef<HTMLElement>("heading")

/** Focus the new heading, for keyboard and screen reader users. */
async function show(answer: boolean) {
  answered.value = answer
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

function reveal() {
  group.value = CHILDREN
  copied.value = ""
  void show(true)
}

function again() {
  guess.value = null
  group.value = CHILDREN
  void show(false)
}

/** On click as well as input: tapping the handle where it rests is a guess too. */
function takeGuess(event: Event) {
  guess.value = Number((event.target as HTMLInputElement).value)
}

/* --- The hundred figures ------------------------------------------------ */

/** Figures in a row: ten while guessing, twenty once sorted. */
const WIDE = 10
const SORTED_WIDE = 20
/** Heights: a guess row and a sorted row in hundredths of the field, a label in px. */
const ROW = 11.5
const SORTED_ROW = 7
const LABEL = 30

interface Band {
  name: string
  share: number
  /** Top of the label: hundredths of the field, then px. */
  y: number
  px: number
}

/** Most wealth first, so the figures counted in the guess stay at the top. */
const bands = computed<Band[]>(() => {
  let y = 0
  return WEALTH_BANDS.map((name, index) => ({ name, share: group.value.shares[index] }))
    .reverse()
    .map((band, index) => {
      const placed = { ...band, y, px: index * LABEL }
      y += Math.ceil(band.share / SORTED_WIDE) * SORTED_ROW
      return placed
    })
})

const fieldHeight = computed(() => {
  if (!answered.value) return `${ROW * WIDE}cqw`
  const last = bands.value[bands.value.length - 1]
  const rows = Math.ceil(last.share / SORTED_WIDE)
  return `calc(${last.y + rows * SORTED_ROW}cqw + ${last.px + LABEL}px)`
})

interface Figure {
  id: number
  tone: "none" | "most" | "least" | "between"
  style: Record<string, string | number>
}

const figures = computed<Figure[]>(() => {
  if (!answered.value) {
    return Array.from({ length: 100 }, (_, id) => ({
      id,
      tone: guess.value !== null && id < guess.value ? "most" : "none",
      style: {
        "--x": (id % WIDE) * (100 / WIDE),
        "--y": Math.floor(id / WIDE) * ROW,
        "--px": 0,
        "--size": 1,
        "--turn": id,
      },
    }))
  }
  const placed: Figure[] = []
  bands.value.forEach((band, index) => {
    const tone = index === 0 ? "most" : index === bands.value.length - 1 ? "least" : "between"
    for (let n = 0; n < band.share; n++) {
      const id = placed.length
      placed.push({
        id,
        tone,
        style: {
          "--x": (n % SORTED_WIDE) * (100 / SORTED_WIDE),
          "--y": band.y + Math.floor(n / SORTED_WIDE) * SORTED_ROW,
          "--px": band.px + LABEL - 6,
          "--size": 0.52,
          "--turn": id,
        },
      })
    }
  })
  return placed
})

/** Tapping the fifth child guesses five. The slider does the same for keyboards. */
function tapField(event: MouseEvent) {
  if (answered.value) return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  if (!box.width || !box.height) return
  const cell = (at: number, size: number) =>
    Math.min(WIDE - 1, Math.max(0, Math.floor((at / size) * WIDE)))
  const count =
    cell(event.clientY - box.top, box.height) * WIDE + cell(event.clientX - box.left, box.width) + 1
  guess.value = guess.value === count ? count - 1 : count
}

/* --- Words --------------------------------------------------------------- */

const score = computed(() => {
  if (guess.value === null) return "You did not guess."
  const gap = guess.value - shareWithMost(CHILDREN)
  if (gap === 0) return `You guessed ${guess.value}. That is the published figure.`
  return `You guessed ${guess.value}, which is ${Math.abs(gap)} too ${gap > 0 ? "many" : "few"}.`
})

const summary = computed(
  () =>
    `Of ${group.value.hundred}, ${shareWithMost(group.value)} live in a household with £1 million or more ` +
    `and ${shareWithLeast(group.value)} in one with less than £20,000.`,
)

const total = computed(() => group.value.shares.reduce((sum, share) => sum + share, 0))

const fieldLabel = computed(
  () =>
    `${group.value.hundred}, by the wealth of the household they live in. ` +
    bands.value.map((band) => `${band.name}: ${band.share}`).join(". ") +
    ".",
)

const copyText =
  `Of 100 children in Great Britain, ${shareWithMost(CHILDREN)} live in a household with £1 million or more ` +
  `and ${shareWithLeast(CHILDREN)} in one with less than £20,000, counting home, private pensions, savings ` +
  `and belongings, less debts. ONS Wealth and Assets Survey, April 2020 to March 2022, Table 2.11. ${PAGE_URL}`

const copied = ref<"" | "Copied" | "Copying was blocked by the browser">("")
async function copyFigure() {
  try {
    await navigator.clipboard.writeText(copyText)
    copied.value = "Copied"
  } catch {
    copied.value = "Copying was blocked by the browser"
  }
}
</script>

<template>
  <div class="hc">
    <header v-if="!answered">
      <p class="hc-where">Here are 100 children. They stand for the under-16s of Great Britain.</p>
      <h1 ref="heading" key="question" tabindex="-1" class="hc-question">
        How many of them live in a household with £1&nbsp;million or more?
      </h1>
      <p id="hc-wealth" class="hc-note">
        Wealth here is property, private pensions, savings and belongings, less mortgages and other
        debts. The state pension and businesses are not counted.
      </p>
    </header>
    <header v-else>
      <h1 ref="heading" key="answer" tabindex="-1" class="hc-answer">
        <span class="hc-number">{{ shareWithMost(CHILDREN) }}</span>
        of 100 children live in a household with £1&nbsp;million or more
      </h1>
      <p class="hc-score">{{ score }}</p>
      <p class="hc-caption">{{ group.hundred }}, by the wealth of their household</p>
    </header>

    <div class="hc-field-wrap">
      <div
        class="hc-field"
        :class="{ 'is-sorted': answered }"
        :style="{ height: fieldHeight }"
        :role="answered ? 'img' : undefined"
        :aria-label="answered ? fieldLabel : undefined"
        :aria-describedby="answered ? 'hc-caveat' : undefined"
        :aria-hidden="answered ? undefined : 'true'"
        @click="tapField"
      >
        <template v-if="answered">
          <p
            v-for="band in bands"
            :key="band.name"
            class="hc-band"
            :style="{ top: `calc(${band.y}cqw + ${band.px}px)` }"
          >
            <span>{{ band.name }}</span
            ><b>{{ band.share }}</b>
          </p>
        </template>
        <svg
          v-for="figure in figures"
          :key="figure.id"
          class="hc-child"
          :class="`is-${figure.tone}`"
          :style="figure.style"
          viewBox="0 0 20 22"
        >
          <circle cx="10" cy="5.2" r="4.2" />
          <path d="M3 21v-4.5a7 7 0 0 1 14 0V21z" />
        </svg>
      </div>
    </div>

    <section v-if="!answered" aria-label="Your guess">
      <output class="hc-guess" for="hc-slider">{{ guess ?? "?" }}</output>
      <input
        id="hc-slider"
        class="hc-slider"
        type="range"
        min="0"
        max="100"
        step="1"
        :value="guess ?? 50"
        aria-label="Your guess, out of 100 children"
        aria-describedby="hc-wealth"
        :aria-valuetext="guess === null ? 'No guess yet' : `${guess} of 100`"
        @input="takeGuess"
        @click="takeGuess"
      />
      <p class="hc-ends" aria-hidden="true"><span>none</span><span>all 100</span></p>
      <button type="button" class="hc-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p class="hc-note">Tap a child or move the slider. Your guess is not stored or sent.</p>
    </section>

    <section v-else aria-label="About these figures">
      <p v-if="total !== 100" class="hc-note">
        ONS rounds each share to a whole number, so these add up to {{ total }}.
      </p>
      <p class="hc-verdict">
        <strong>{{ shareWithLeast(CHILDREN) }}</strong> live in a household with less than £20,000,
        home and private pensions included. That is about two children at the bottom for each one at
        the top.
      </p>
      <fieldset class="hc-ages">
        <legend>Now sort 100 people of another age</legend>
        <button
          v-for="choice in AGE_GROUPS"
          :key="choice.label"
          type="button"
          class="hc-age"
          :aria-pressed="choice === group"
          @click="group = choice"
        >
          {{ choice.label }}
        </button>
      </fieldset>
      <p class="hc-summary" role="status">{{ summary }}</p>
      <div class="hc-actions">
        <button type="button" class="hc-link" @click="copyFigure">
          Copy the children's figures with their source
        </button>
        <span class="hc-copied" role="status">{{ copied }}</span>
        <button type="button" class="hc-link" @click="again">Ask me again</button>
      </div>
      <p class="hc-body">
        Next:
        <router-link to="/tools/middle-household"
          >guess what the household in the middle has</router-link
        >, or <router-link to="/story">see all household wealth as 1,000 coins</router-link>.
      </p>
      <p id="hc-caveat" class="hc-note">
        The wealth is the whole household's, not the child's. Someone who lives with their parents
        counts in their parents' household. Great Britain, April 2020 to March 2022, from a survey
        that reached {{ group.surveyed.toLocaleString("en-GB") }} people in this age group. ONS
        gives no margin of error for this table. ONS interviewed by telephone during the pandemic
        and asks for caution with this period. In December 2026 it said it had found errors in some
        pensions for April 2018 to March 2022 and would publish corrected tables, so these figures
        may change. The Wealth and Assets Survey {{ WAS_ACCREDITATION_LOSS }}.
      </p>
      <SourceCitation
        :source="AGE_WEALTH_SOURCE.name"
        :source-url="AGE_WEALTH_SOURCE.url"
        :access-date="AGE_WEALTH_SOURCE.accessed"
      />
    </section>
  </div>
</template>

<style scoped>
.hc {
  max-width: 640px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.hc :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.hc h1:focus {
  outline: none;
}
.hc-question,
.hc-answer,
.hc-guess {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.hc-question {
  margin: 0 0 12px;
  font-size: clamp(28px, 7.6vw, 40px);
}
.hc-answer {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 0 0 10px;
  font-size: clamp(22px, 6vw, 32px);
}
.hc-number {
  font-size: clamp(88px, 26vw, 132px);
  line-height: 0.85;
  color: var(--wl-red);
}
.hc-where,
.hc-body,
.hc-score {
  margin: 0 0 12px;
  font-size: 17px;
  line-height: 1.55;
}
.hc-note {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.hc-body a {
  color: var(--wl-red);
  text-decoration: underline;
}
.hc-caption {
  max-width: 420px;
  margin: 0 auto -8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--wl-ink);
}
.hc-caption::first-letter {
  text-transform: uppercase;
}
.hc-verdict {
  margin: 16px 0 20px;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 20px;
  line-height: 1.4;
}

/* --- Ages --- */
.hc-ages {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
}
.hc-ages legend {
  margin-bottom: 8px;
  font-size: 15px;
  font-weight: 600;
  color: var(--wl-ink);
}
.hc-age {
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--wl-rule-strong);
  border-radius: 3px;
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 15px;
  cursor: pointer;
}
.hc-age[aria-pressed="true"] {
  border-color: var(--wl-ink);
  background: var(--wl-ink);
  color: var(--wl-paper);
}
.hc-summary {
  margin: 14px 0 0;
  font-size: 15px;
  line-height: 1.5;
}

/* --- The hundred --- */
.hc-field-wrap {
  max-width: 420px;
  margin: 18px auto;
  container-type: inline-size;
}
.hc-field {
  position: relative;
  cursor: pointer;
  transition: height 0.9s cubic-bezier(0.3, 0, 0.1, 1);
}
.hc-field.is-sorted {
  cursor: default;
}
.hc-child {
  position: absolute;
  top: 0;
  left: 0;
  width: 10cqw;
  height: 11cqw;
  padding: 0.6cqw;
  overflow: visible;
  transform-origin: 0 0;
  transform: translate(calc(var(--x) * 1cqw), calc(var(--y) * 1cqw + var(--px) * 1px))
    scale(var(--size));
  fill: transparent;
  stroke: var(--wl-ink-muted);
  stroke-width: 1.2;
  transition:
    transform 0.9s cubic-bezier(0.3, 0, 0.1, 1) calc(var(--turn) * 5ms),
    fill 0.25s,
    stroke 0.25s;
}
.hc-child.is-most {
  fill: var(--wl-red);
  stroke: var(--wl-red);
}
.hc-child.is-between {
  fill: var(--wl-ink-muted);
  stroke: var(--wl-ink-muted);
}
.hc-child.is-least {
  fill: var(--wl-ink);
  stroke: var(--wl-ink);
}
.hc-band {
  position: absolute;
  right: 0;
  left: 0;
  display: flex;
  justify-content: space-between;
  margin: 0;
  padding-top: 3px;
  border-top: 1px solid var(--wl-rule);
  font-size: 14px;
  line-height: 18px;
  color: var(--wl-ink);
}

/* --- Guess --- */
.hc-guess {
  display: block;
  margin: 0;
  font-size: 56px;
  text-align: center;
}
.hc-slider {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  accent-color: var(--wl-red);
  cursor: pointer;
}
.hc-ends {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.hc-go {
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
.hc-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin: 8px 0 12px;
}
.hc-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
.hc-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .hc-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
  }
  .hc-age:hover {
    border-color: var(--wl-red);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hc-child,
  .hc-field {
    transition: none;
  }
}
</style>
