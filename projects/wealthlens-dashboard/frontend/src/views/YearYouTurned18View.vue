<script setup lang="ts">
/**
 * YearYouTurned18View: one question a visitor can answer in a minute.
 *
 * "The year you turned 18, how many years' pay was a home?" Pick a place and the year,
 * see that year's home drawn in storeys (one storey is one year of typical pay), guess
 * today's, then see the ONS figures. The guess is not stored, sent or put in the address;
 * the place and the year are, so a link can show someone else the same two houses.
 *
 * Route: /tools/year-you-turned-18
 */
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from "vue"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"
import PayHouses from "@/components/PayHouses.vue"
import SourceCitation from "@/components/SourceCitation.vue"
import { useReducedMotion } from "@/composables/useReducedMotion"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import {
  addressFor,
  ALL_REGIONS,
  BASE_SCALE,
  buildAnswer,
  CHART_PATH,
  COUNTRIES,
  councilPlaces,
  DEFAULT_YEAR,
  ENGLAND,
  figureAt,
  findCouncils,
  FIRST_YEAR,
  highestFigure,
  inText,
  isCouncilCode,
  labelOf,
  LAST_YEAR,
  missingYear,
  parseAddress,
  plainName,
  pounds,
  REGIONS,
  regionNameOf,
  roundTenth,
  scaleTop,
  SOURCE,
  tenths,
  YEARS,
  type CouncilFile,
  type Figure,
  type Place,
} from "@/utils/homeYearsOfPay"

const PAGE_URL = `${SITE_URL}/tools/year-you-turned-18`
const COUNCIL_FILE = `${import.meta.env.BASE_URL}data/home-years-of-pay-councils.json`

usePageMeta({
  title: "The year you turned 18",
  description:
    "The year you turned 18, how many years' pay was a home? Pick a place and a year, guess today's figure, then see the ONS data. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("year-you-turned-18"),
})

const { prefersReducedMotion } = useReducedMotion()

/* --- What the visitor has chosen --------------------------------------------------- */

const place = shallowRef<Place>(ENGLAND)
const year = ref(DEFAULT_YEAR)
/** Null until the visitor moves the roof, so the page never suggests a number. */
const guess = ref<number | null>(null)
/** True once the visitor pressed the button without a guess for this place. */
const skipped = ref(false)
const revealed = ref(false)
/** The address only carries a place and a year once the visitor has chosen one. */
const chose = ref(false)

const top = computed(() => scaleTop(place.value))
const answer = computed(() => buildAnswer(place.value, year.value))
const chosenFigure = computed(() => figureAt(place.value, year.value))
const nowFigure = computed(() => answer.value?.now ?? null)
/** The year chosen is the year to guess: its figure is held back until the reveal. */
const sameYear = computed(
  () => chosenFigure.value !== null && chosenFigure.value.year === nowFigure.value?.year,
)
const heldBack = computed(() => sameYear.value && !revealed.value)
/** The left house as the page may show it now. */
const thenFigure = computed(() => (heldBack.value ? null : chosenFigure.value))

/** The scale is shared by both houses and set by the place; say so when it changes. */
const scaleNote = ref("")
watch([top, place], ([next], [before]) => {
  // A place from the address is the first the visitor sees, so nothing has changed for them.
  if (next === before || !chose.value) {
    scaleNote.value = ""
    return
  }
  scaleNote.value = `The scale has changed. It now goes up to ${next} years of pay, so that the highest year for ${inText(place.value)} fits.`
})

const answerLive = useTemplateRef<HTMLElement>("answerLive")
const answerBlock = useTemplateRef<HTMLElement>("answerBlock")
const houses = useTemplateRef<InstanceType<typeof PayHouses>>("houses")

/* --- Councils: the file is fetched only once the search is opened ------------------- */

const councils = shallowRef<Place[]>([])
const councilStatus = ref<"idle" | "loading" | "ready" | "failed">("idle")
const councilOpen = ref(false)
const typed = ref("")
const councilBox = useTemplateRef<HTMLElement>("councilBox")
const councilToggle = useTemplateRef<HTMLButtonElement>("councilToggle")
const councilInput = useTemplateRef<HTMLInputElement>("councilInput")
/** Set while a council named in the address loads, and when it cannot be shown. */
const addressNote = ref("")

let loading: Promise<void> | null = null
function loadCouncils(): Promise<void> {
  if (councilStatus.value === "ready") return Promise.resolve()
  if (loading) return loading
  councilStatus.value = "loading"
  loading = (async () => {
    try {
      const response = await fetch(COUNCIL_FILE)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const file = (await response.json()) as CouncilFile
      if (!Array.isArray(file.councils) || !file.councils.length) throw new Error("empty")
      councils.value = councilPlaces(file)
      councilStatus.value = "ready"
    } catch {
      councilStatus.value = "failed"
    } finally {
      loading = null
    }
  })()
  return loading
}

async function toggleCouncils() {
  councilOpen.value = !councilOpen.value
  if (!councilOpen.value) return
  const wait = loadCouncils()
  await nextTick()
  councilInput.value?.focus()
  await wait
}

const matches = computed(() => findCouncils(councils.value, typed.value, 200))
const shown = computed(() => matches.value.slice(0, 8))

const councilMessage = computed(() => {
  if (councilStatus.value === "loading") return "Loading the councils."
  if (councilStatus.value === "failed") {
    return "Councils could not be loaded. The countries and regions still work."
  }
  if (!typed.value.trim()) return "Type part of a name, such as Hartlepool or Camden."
  if (!matches.value.length) return `No council matches "${typed.value.trim()}".`
  const total = matches.value.length
  return total > shown.value.length
    ? `Showing ${shown.value.length} of ${total} matches. Type more to narrow them.`
    : `${total} ${total === 1 ? "council matches" : "councils match"}.`
})

function pickCouncil(council: Place) {
  choosePlace(council)
  councilOpen.value = false
  typed.value = ""
  void nextTick(() => councilToggle.value?.focus())
}

/** Down and up move through the matches; Escape closes the search. */
function walk(event: KeyboardEvent) {
  const buttons = Array.from(councilBox.value?.querySelectorAll<HTMLElement>(".hy-result") ?? [])
  const at = buttons.indexOf(document.activeElement as HTMLElement)
  if (event.key === "ArrowDown") {
    event.preventDefault()
    buttons[Math.min(buttons.length - 1, at + 1)]?.focus()
  } else if (event.key === "ArrowUp") {
    event.preventDefault()
    if (at <= 0) councilInput.value?.focus()
    else buttons[at - 1]?.focus()
  } else if (event.key === "Escape") {
    councilOpen.value = false
    void nextTick(() => councilToggle.value?.focus())
  }
}

/* --- Choosing --------------------------------------------------------------------- */

/** Once the visitor picks a place, a council still loading from the address is dropped. */
let placePicked = false

function choosePlace(next: Place) {
  placePicked = true
  // A guess is about one place's houses: a new place starts without one. A new year keeps it.
  if (next.code !== place.value.code) {
    guess.value = null
    skipped.value = false
  }
  place.value = next
  chose.value = true
  addressNote.value = ""
}

function onPlaceSelect(event: Event) {
  const code = (event.target as HTMLSelectElement).value
  const next = ALL_REGIONS.find((candidate) => candidate.code === code)
  if (next) choosePlace(next)
}

function onYearSelect(event: Event) {
  year.value = Number((event.target as HTMLSelectElement).value)
  chose.value = true
}

function takeGuess(value: number) {
  guess.value = value
}

async function reveal() {
  if (revealed.value) {
    revealed.value = false
    await nextTick()
    // The button that was pressed is gone: the next thing to do is move the roof.
    houses.value?.focusGuess()
    return
  }
  copied.value = ""
  skipped.value = guess.value === null
  revealed.value = true
  await nextTick()
  // The button that was pressed is gone, so focus moves on to the rest of the answer.
  answerBlock.value?.focus({ preventScroll: true })
  answerLive.value?.scrollIntoView({
    block: "start",
    behavior: prefersReducedMotion.value ? "auto" : "smooth",
  })
}

/* --- The address ------------------------------------------------------------------ */

/** Put the place and year in the address bar without a new history entry or a scroll. */
watch([place, year, chose], () => {
  if (!chose.value || typeof window === "undefined") return
  const { pathname, hash } = window.location
  const ending = `${addressFor(place.value.code, year.value)}${hash}`
  // The router writes `current` back over this entry when the visitor leaves the page, so it
  // has to carry the choice too, or Back would open on England and 1997.
  const state = window.history.state as { current?: unknown } | null
  const current = state?.current
  const next =
    typeof current === "string"
      ? { ...state, current: `${current.split(/[?#]/)[0]}${ending}` }
      : state
  window.history.replaceState(next, "", `${pathname}${ending}`)
})

/** Anything in the address that is not a place or year ONS covers is ignored. */
async function readAddress() {
  if (typeof window === "undefined") return
  const query = Object.fromEntries(new URLSearchParams(window.location.search))
  const wanted = parseAddress(query)
  if (wanted.year !== null) year.value = wanted.year
  if (wanted.placeCode === null) return
  const region = ALL_REGIONS.find((candidate) => candidate.code === wanted.placeCode)
  if (region) {
    place.value = region
  } else if (isCouncilCode(wanted.placeCode)) {
    addressNote.value = "Loading the council in this link. England is shown until then."
    await loadCouncils()
    if (placePicked) return
    addressNote.value = ""
    const council = councils.value.find((candidate) => candidate.code === wanted.placeCode)
    if (council) {
      // Anything guessed so far was about England.
      guess.value = null
      skipped.value = false
      revealed.value = false
      place.value = council
    } else if (councilStatus.value === "ready") {
      addressNote.value = "That council is not in the ONS table, so England is shown instead."
    } else addressNote.value = "Councils could not be loaded, so England is shown instead."
  }
}
void readAddress()

/* --- Words ------------------------------------------------------------------------ */

const where = computed(() => inText(place.value))
const placeName = computed(() => plainName(place.value.name))

/** The year's home, said before the guess, or what ONS lacks for that year. */
const thenLine = computed(() => {
  if (!answer.value) return `ONS has no figures for ${placeName.value}.`
  if (sameYear.value) return `${year.value} is the latest year ONS has for ${where.value}.`
  if (!chosenFigure.value) return missingYear(place.value, year.value, nowFigure.value?.year)
  return `In ${year.value} a typical home in ${where.value} cost ${tenths(chosenFigure.value.ratio)} years of typical pay.`
})

const askLine = computed(() =>
  sameYear.value
    ? `How many years of typical pay did a typical home cost? Drag the second roof to guess.`
    : `And in ${nowFigure.value?.year ?? LAST_YEAR}? Drag the second roof to guess.`,
)

const score = computed(() => {
  if (!nowFigure.value) return ""
  if (guess.value === null) return skipped.value ? "You did not guess." : ""
  // Worked out from the two numbers on the page, so 7.0 against 6.0 is 1.0 and not 1.1.
  const gap = roundTenth(roundTenth(guess.value) - roundTenth(nowFigure.value.ratio))
  const said = tenths(guess.value)
  if (Math.abs(gap) < 0.05) return `You guessed ${said}. That matches the figure shown.`
  return `You guessed ${said}, which is ${Math.abs(gap).toFixed(1)} ${gap > 0 ? "too high" : "too low"}.`
})

const pictureLabel = computed(() => {
  const left = thenFigure.value
    ? `${year.value}, ${tenths(thenFigure.value.ratio)} years of pay`
    : heldBack.value
      ? `${year.value}, the year to guess`
      : `${year.value}, no figure from ONS`
  const right = revealed.value
    ? `${nowFigure.value?.year}, ${tenths(nowFigure.value?.ratio ?? 0)} years of pay` +
      (guess.value === null ? "" : `, and your guess, ${tenths(guess.value)}`)
    : guess.value === null
      ? "today, not guessed yet"
      : `today, your guess is ${tenths(guess.value)} years of pay`
  return `Two houses on one scale, where one storey is one year of pay, for ${placeName.value}. Left: ${left}. Right: ${right}.`
})

const money = computed(() =>
  [chosenFigure.value, nowFigure.value]
    .filter((figure): figure is Figure => figure !== null)
    .filter((figure, at, all) => all.findIndex((other) => other.year === figure.year) === at)
    .filter((figure) => figure.price !== null && figure.pay !== null)
    .map((figure) => ({
      year: figure.year,
      price: pounds(figure.price ?? 0),
      pay: pounds(figure.pay ?? 0),
    })),
)

/* --- The chart and its table ------------------------------------------------------ */

const BAR = 10
const CHART_W = YEARS.length * BAR - 3
const CHART_BASE = 66
const CHART_H = 92

const bars = computed(() =>
  YEARS.map((y, at) => {
    const figure = figureAt(place.value, y)
    const high = figure ? Math.max(2, (figure.ratio / top.value) * (CHART_BASE - 6)) : 0
    return {
      year: y,
      x: at * BAR,
      y: CHART_BASE - high,
      height: high,
      missing: figure === null,
      mark: y === year.value ? "chosen" : y === nowFigure.value?.year ? "now" : "",
    }
  }),
)

function labelX(x: number) {
  return Math.min(CHART_W - 14, Math.max(14, x + 3.5))
}

/** The two year labels share the line unless the years are close; then one drops below. */
const closeYears = computed(() => Math.abs(year.value - (nowFigure.value?.year ?? LAST_YEAR)) < 4)

const chartLabel = computed(() => {
  const peak = highestFigure(place.value)
  return (
    `Years of pay for a typical home in ${where.value}, ${FIRST_YEAR} to ${LAST_YEAR}. ` +
    (peak ? `Highest: ${tenths(peak.ratio)} in ${peak.year}. ` : "") +
    (sameYear.value
      ? `${year.value} is marked in red. `
      : `${year.value} is marked in red and ${nowFigure.value?.year ?? LAST_YEAR} in black. `) +
    `The table below has every year.`
  )
})

const tableRows = computed(() =>
  YEARS.map((y, at) => {
    // Read one by one: ONS can have a year's price and no pay, and then no ratio.
    const ratio = place.value.ratio[at]
    return {
      Year: place.value.weekly.includes(y) ? `${y}*` : String(y),
      "Years of pay": ratio === null ? null : ratio.toFixed(2),
      "Home price (£)": place.value.price[at],
      "Yearly pay (£)": place.value.pay[at],
    }
  }),
)
const tableCaption = computed(
  () =>
    `Years of pay, home price and yearly pay in ${where.value}, ${FIRST_YEAR} to ${LAST_YEAR}. A dash means ONS has no figure. ` +
    (place.value.weekly.length ? "* ONS worked out pay for these years from weekly pay." : ""),
)

/* --- Sharing ---------------------------------------------------------------------- */

const pageLink = computed(() => `${PAGE_URL}${addressFor(place.value.code, year.value)}`)

const releaseDate = new Date(`${SOURCE.released}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

const copyLine = computed(() => {
  const found = answer.value
  if (!found) return pageLink.value
  const before = sameYear.value ? null : found.then
  const now = `In ${found.now.year} ${before ? "it cost" : `a typical home in ${where.value} cost`} ${tenths(found.now.ratio)}${before ? "" : " years of typical pay"}.`
  const first = before
    ? `In ${before.year} a typical home in ${where.value} cost ${tenths(before.ratio)} years of typical pay. `
    : ""
  return `${first}${now} ONS, House price to workplace-based earnings ratio, released ${releaseDate}. ${pageLink.value}`
})

const copied = ref<"" | "Copied" | "Copying was blocked by the browser">("")
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copied.value = "Copied"
  } catch {
    copied.value = "Copying was blocked by the browser"
  }
}

onBeforeUnmount(() => {
  loading = null
})
</script>

<template>
  <div class="hy">
    <header>
      <h1 class="hy-question">The year you turned 18, how many years' pay was a home?</h1>
    </header>

    <section class="hy-choose" aria-label="Choose a place and a year">
      <div class="hy-field">
        <label for="hy-place">Place</label>
        <select id="hy-place" :value="place.code" @change="onPlaceSelect">
          <option v-if="place.kind === 'council'" :value="place.code">
            {{ labelOf(place.name) }}
          </option>
          <optgroup label="Countries">
            <option v-for="country in COUNTRIES" :key="country.code" :value="country.code">
              {{ country.name }}
            </option>
          </optgroup>
          <optgroup label="English regions">
            <option v-for="region in REGIONS" :key="region.code" :value="region.code">
              {{ labelOf(region.name) }}
            </option>
          </optgroup>
        </select>
      </div>
      <div class="hy-field">
        <label for="hy-year">The year you turned 18</label>
        <select id="hy-year" :value="year" @change="onYearSelect">
          <option v-for="y in YEARS" :key="y" :value="y">{{ y }}</option>
        </select>
      </div>

      <div ref="councilBox" class="hy-council">
        <button
          ref="councilToggle"
          type="button"
          class="hy-link"
          :aria-expanded="councilOpen"
          aria-controls="hy-council-panel"
          @click="toggleCouncils"
        >
          Find a council
        </button>
        <div v-if="councilOpen" id="hy-council-panel" class="hy-panel" @keydown="walk">
          <label for="hy-council-input">Type a council in England or Wales</label>
          <input
            id="hy-council-input"
            ref="councilInput"
            v-model="typed"
            type="search"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
          />
          <p class="hy-note" role="status">{{ councilMessage }}</p>
          <button
            v-if="councilStatus === 'failed'"
            type="button"
            class="hy-link"
            @click="loadCouncils"
          >
            Try again
          </button>
          <ul v-if="shown.length" class="hy-results">
            <li v-for="council in shown" :key="council.code">
              <button type="button" class="hy-result" @click="pickCouncil(council)">
                {{ council.name }}
                <span>{{ regionNameOf(council.region ?? "") }}</span>
              </button>
            </li>
          </ul>
        </div>
      </div>
      <p v-if="addressNote" class="hy-note" role="status">{{ addressNote }}</p>
    </section>

    <!-- The answer is announced once, from here; the rest of it sits below the houses. -->
    <div ref="answerLive" class="hy-live" aria-live="polite" aria-atomic="true">
      <p v-if="revealed && answer" class="hy-answer">{{ answer.headline }}</p>
    </div>
    <template v-if="!revealed">
      <p class="hy-then">{{ thenLine }}</p>
      <p class="hy-then hy-ask">{{ askLine }}</p>
    </template>

    <PayHouses
      ref="houses"
      :top="top"
      :then="thenFigure?.ratio ?? null"
      :then-note="heldBack ? 'Guess first' : 'No figure'"
      :now="nowFigure?.ratio ?? 0"
      :guess="guess"
      :revealed="revealed"
      :label="pictureLabel"
      :guess-name="`a typical home in ${where} today`"
      @update:guess="takeGuess"
    />

    <div class="hy-caps">
      <p class="hy-cap is-then" :class="{ 'is-missing': !thenFigure }">
        <span>{{ year }}</span>
        <b>{{ thenFigure ? tenths(thenFigure.ratio) : heldBack ? "?" : "No figure" }}</b>
        <i v-if="thenFigure">years</i>
      </p>
      <p class="hy-cap is-now">
        <span>{{ revealed ? (nowFigure?.year ?? LAST_YEAR) : "Your guess" }}</span>
        <b>{{ revealed ? tenths(nowFigure?.ratio ?? 0) : guess === null ? "?" : tenths(guess) }}</b>
        <i v-if="revealed || guess !== null">years</i>
      </p>
    </div>

    <p class="hy-scale" :class="{ 'is-changed': scaleNote && top !== BASE_SCALE }">
      <template v-if="scaleNote">
        <span role="status">{{ scaleNote }}</span>
      </template>
      <template v-else>One storey is one year of pay. The scale goes up to {{ top }}.</template>
    </p>

    <section v-if="!revealed" aria-label="Your guess" class="hy-guessing">
      <button type="button" class="hy-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p class="hy-note">The arrow keys move the roof too. Your guess is not stored or sent.</p>
    </section>

    <section ref="answerBlock" class="hy-answer-block" aria-label="About this answer" tabindex="-1">
      <template v-if="revealed && answer">
        <p v-if="answer.missing" class="hy-score">{{ answer.missing }}</p>
        <p v-if="score" class="hy-score">{{ score }}</p>
        <p class="hy-note hy-money-lead">A typical home's price against a typical year's pay</p>
        <ul class="hy-money">
          <li v-for="row in money" :key="row.year">
            <span class="hy-year">{{ row.year }}</span>
            <b>{{ row.price }}</b> against <b>{{ row.pay }}</b>
          </li>
        </ul>
        <p v-if="answer.change" class="hy-body">{{ answer.change }}</p>
        <p class="hy-verdict">{{ answer.peak }}</p>
        <p v-for="caution in answer.cautions" :key="caution" class="hy-note">{{ caution }}</p>
        <button type="button" class="hy-go is-quiet" @click="reveal">Guess again</button>
      </template>
    </section>

    <section v-if="revealed" class="hy-chart" aria-labelledby="hy-chart-title">
      <h2 id="hy-chart-title" class="hy-sub">Every year for {{ placeName }}</h2>
      <svg
        class="hy-bars"
        :viewBox="`0 0 ${CHART_W} ${CHART_H}`"
        role="img"
        :aria-label="chartLabel"
      >
        <line :x1="0" :x2="CHART_W" :y1="CHART_BASE" :y2="CHART_BASE" class="hy-axis" />
        <template v-for="bar in bars" :key="bar.year">
          <rect
            v-if="!bar.missing"
            :x="bar.x"
            :y="bar.y"
            width="7"
            :height="bar.height"
            :class="['hy-bar', bar.mark && `is-${bar.mark}`]"
          />
          <path
            v-else
            :d="`M${bar.x} ${CHART_BASE - 3}H${bar.x + 7}`"
            :class="['hy-gap', bar.mark && `is-${bar.mark}`]"
          />
        </template>
        <text
          :x="labelX(bars[year - FIRST_YEAR].x)"
          :y="CHART_BASE + 13"
          class="hy-bar-label is-chosen"
        >
          {{ year }}
        </text>
        <text
          v-if="!sameYear"
          :x="labelX(bars[(nowFigure?.year ?? LAST_YEAR) - FIRST_YEAR].x)"
          :y="CHART_BASE + (closeYears ? 25 : 13)"
          class="hy-bar-label is-now"
        >
          {{ nowFigure?.year ?? LAST_YEAR }}
        </text>
      </svg>
      <AccessibleDataTable
        :rows="tableRows"
        :columns="['Year', 'Years of pay', 'Home price (£)', 'Yearly pay (£)']"
        :numeric-columns="['Home price (£)', 'Yearly pay (£)']"
        :caption="tableCaption"
      />
    </section>

    <section v-if="revealed" class="hy-share" aria-label="Share this answer">
      <p class="hy-body">
        This link shows the same place and year:
        <a :href="pageLink">{{ pageLink }}</a>
      </p>
      <div class="hy-actions">
        <button type="button" class="hy-link" @click="copyText(pageLink)">Copy the link</button>
        <button type="button" class="hy-link" @click="copyText(copyLine)">
          Copy a sentence with its source
        </button>
        <span class="hy-copied" role="status">{{ copied }}</span>
      </div>
      <p class="hy-body">
        Next:
        <router-link to="/tools/middle-household"
          >guess what the household in the middle has</router-link
        >.
      </p>
    </section>

    <section class="hy-read" aria-labelledby="hy-read-title">
      <h2 id="hy-read-title" class="hy-sub">How to read this</h2>
      <ul class="hy-list">
        <li>
          Typical means the median: half of homes sold for less, half for more. Pay is one full-time
          worker's yearly pay before tax, for jobs in that area, not the pay of people who live
          there. Prices are for homes sold in the year to September.
        </li>
        <li>
          Years of pay is not the monthly cost. Mortgage rates and deposits also changed, and a
          couple has two wages.
        </li>
        <li>
          ONS worked out 1997 and 1998 pay from weekly pay, so be careful with those two years. It
          did the same for some council years, which the table marks with an asterisk.
        </li>
        <li>
          England and Wales only. ONS does not cover Scotland and Northern Ireland in this table.
        </li>
        <li>Pay for {{ LAST_YEAR }} is provisional.</li>
        <li>
          A year ONS has no figure for is left blank and said so. It is never filled in or counted
          as zero.
        </li>
      </ul>
      <p class="hy-note">
        Tables {{ SOURCE.tables }}, released {{ releaseDate }}. Next release March 2027. Contains
        public sector information licensed under the {{ SOURCE.licence }}.
        <router-link :to="CHART_PATH">See the full chart for every region.</router-link>
      </p>
      <SourceCitation
        :source="SOURCE.name"
        :source-url="SOURCE.url"
        :access-date="SOURCE.accessed"
      />
    </section>
  </div>
</template>

<style scoped>
.hy {
  max-width: 640px;
  margin: 0 auto;
  padding: 20px 16px 64px;
  color: var(--wl-ink-body);
}
.hy :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.hy h1:focus,
.hy-answer-block:focus {
  outline: none;
}
.hy-question,
.hy-sub,
.hy-cap b,
.hy-answer {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.hy-question {
  margin: 0 0 14px;
  font-size: clamp(24px, 6.4vw, 38px);
}
.hy-sub {
  margin: 28px 0 10px;
  font-size: 24px;
}
.hy-body,
.hy-score,
.hy-then {
  margin: 0 0 12px;
  font-size: 17px;
  line-height: 1.5;
}
.hy-then {
  color: var(--wl-ink);
  font-size: 16px;
  font-weight: 600;
}
.hy-note {
  margin: 0 0 10px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.hy-body a,
.hy-note a {
  color: var(--wl-red);
  text-decoration: underline;
  overflow-wrap: anywhere;
}

/* --- Choosers --- */
.hy-choose {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 12px;
  margin-bottom: 8px;
}
.hy-field {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.hy-field label,
.hy-panel label {
  margin-bottom: 4px;
  font-size: 14px;
  font-weight: 600;
  color: var(--wl-ink);
}
.hy-field select,
.hy-panel input {
  width: 100%;
  min-height: 48px;
  padding: 0 10px;
  border: 1px solid var(--wl-rule-strong);
  border-radius: 3px;
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 16px;
}
.hy-council,
.hy-choose > .hy-note {
  grid-column: 1 / -1;
}
.hy-panel {
  display: flex;
  flex-direction: column;
  padding: 12px;
  border: 1px solid var(--wl-rule-strong);
  border-radius: 3px;
  background: var(--wl-card);
}
.hy-panel .hy-note {
  margin: 6px 0 0;
}
.hy-results {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}
.hy-result {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 44px;
  padding: 6px 8px;
  border: 0;
  border-bottom: 1px solid var(--wl-rule);
  background: none;
  color: var(--wl-ink);
  font-size: 16px;
  text-align: left;
  cursor: pointer;
}
.hy-result span {
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.hy-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}

/* --- Figure captions --- */
.hy-caps {
  position: relative;
  max-width: 440px;
  height: 58px;
  margin: 2px auto 0;
}
.hy-cap {
  position: absolute;
  top: 0;
  margin: 0;
  width: 34%;
  text-align: center;
  line-height: 1.1;
}
.hy-cap.is-then {
  left: calc(12.2% - 2%);
}
.hy-cap.is-now {
  left: calc(48.9% - 2%);
}
.hy-cap span {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: var(--wl-ink-muted);
}
.hy-cap b {
  font-size: 34px;
}
.hy-cap.is-missing b {
  font-size: 20px;
  line-height: 1.5;
}
.hy-cap.is-now b {
  color: var(--wl-red);
}
.hy-cap i {
  margin-left: 4px;
  font-size: 13px;
  font-style: normal;
  color: var(--wl-ink-muted);
}
.hy-scale {
  max-width: 440px;
  margin: 0 auto 12px;
  font-size: 13px;
  line-height: 1.4;
  color: var(--wl-ink-muted);
}
.hy-scale.is-changed {
  color: var(--wl-ink);
  font-weight: 600;
}

/* --- Guess and answer --- */
.hy-go {
  width: 100%;
  min-height: 52px;
  margin: 4px 0 10px;
  border: 1px solid var(--wl-red);
  border-radius: 3px;
  background: var(--wl-red);
  color: var(--wl-paper);
  font-size: 17px;
  font-weight: 600;
  cursor: pointer;
}
.hy-go.is-quiet {
  background: transparent;
  color: var(--wl-red);
}
.hy-live {
  scroll-margin-top: 96px;
}
@media (min-width: 768px) {
  .hy-live {
    scroll-margin-top: 130px;
  }
}
.hy-answer {
  margin: 0 0 12px;
  font-size: clamp(24px, 6.6vw, 32px);
}
.hy-money-lead {
  margin: 0;
}
.hy-money {
  margin: 0 0 14px;
  padding: 0;
  list-style: none;
  font-size: 17px;
  line-height: 1.7;
}
.hy-money b {
  color: var(--wl-ink);
}
.hy-year {
  display: inline-block;
  min-width: 3.4em;
  font-weight: 600;
  color: var(--wl-ink-muted);
}
.hy-verdict {
  margin: 14px 0;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 18px;
  line-height: 1.4;
}

/* --- Chart --- */
.hy-bars {
  display: block;
  width: 100%;
  height: auto;
}
.hy-axis {
  stroke: var(--wl-ink);
  stroke-width: 1;
}
.hy-bar {
  /* Lighter than the black and red bars, and still over 3:1 against the page. */
  fill: color-mix(in srgb, var(--wl-ink-muted) 74%, var(--wl-paper));
}
.hy-bar.is-chosen {
  fill: var(--wl-red);
}
.hy-bar.is-now {
  fill: var(--wl-ink);
}
.hy-gap {
  stroke: var(--wl-ink-muted);
  stroke-width: 1.5;
  stroke-dasharray: 2 1.5;
}
.hy-bar-label {
  font-family: var(--wl-sans);
  font-size: 9px;
  font-weight: 600;
  text-anchor: middle;
}
.hy-bar-label.is-chosen {
  fill: var(--wl-red);
}
.hy-bar-label.is-now {
  fill: var(--wl-ink);
}

/* --- Share and notes --- */
.hy-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 20px;
  margin: 0 0 12px;
}
.hy-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.hy-list {
  margin: 0 0 14px;
  padding-left: 20px;
  list-style: disc;
  font-size: 15px;
  line-height: 1.55;
}
.hy-list li {
  margin-bottom: 8px;
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .hy-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
    color: var(--wl-paper);
  }
  .hy-result:hover {
    background: var(--wl-red-soft);
  }
}
</style>
