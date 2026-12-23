<script setup lang="ts">
/**
 * PayDrawingView: one question a visitor can answer in a minute, by drawing.
 *
 * The chart shows average pay, after rising prices, from 2000 to 2008. The visitor drags the
 * end of the line to where they think it had got to by 2025, then sees the line ONS measured.
 * The guess is not stored, sent or put in the address. Every figure and its source is in
 * src/utils/payDrawing.ts.
 *
 * Route: /tools/pay-since-2008
 */
import { computed, nextTick, ref, useTemplateRef } from "vue"
import AccessibleDataTable from "@/components/AccessibleDataTable.vue"
import NextQuestion from "@/components/NextQuestion.vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import {
  ACCESSED,
  ANSWER,
  copyText as buildCopyText,
  CPI_SOURCE,
  CPIH_SOURCE,
  FIRST,
  GAIN_AFTER,
  GAIN_BEFORE,
  LAST,
  LOWEST_YEAR,
  PACE_2025,
  PASSED_YEAR,
  PAYSLIP,
  PAYSLIP_RISE,
  PAYSLIP_SOURCE,
  PRICE_RISE,
  REAL_PAY,
  REAL_RISE,
  REAL_RISE_CPI,
  REAL_SOURCE,
  scoreLine,
  TURN,
  YEARS,
} from "@/utils/payDrawing"

const PAGE_URL = `${SITE_URL}/tools/pay-since-2008`

usePageMeta({
  title: "Where did pay go after 2008?",
  description:
    "Average pay was rising faster than prices before 2008. Draw where it went next, then see the ONS figures. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("pay-since-2008"),
})

const answered = ref(false)
/** Null until the visitor moves the line, so the page never suggests an answer. */
const guess = ref<number | null>(null)
const heading = useTemplateRef<HTMLElement>("heading")
const chart = useTemplateRef<SVGSVGElement>("chart")
const copied = ref<"" | "Copied" | "Copying was blocked by the browser">("")

/** Focus the new heading, for keyboard and screen reader users. */
async function show(answer: boolean) {
  answered.value = answer
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0 })
}

function reveal() {
  copied.value = ""
  void show(true)
}

function again() {
  guess.value = null
  void show(false)
}

/** On click as well as input: tapping the handle where it rests is a guess too. */
function takeGuess(event: Event) {
  guess.value = Number((event.target as HTMLInputElement).value)
}

/* --- The chart, in units of a 360 by 300 drawing --------------------------- */

const LOW = 400
const HIGH = 800
const LEFT = 40
const RIGHT = 336
const TOP = 16
const BASE = 264
const GRID = [400, 500, 600, 700, 800]

const x = (year: number) => LEFT + ((year - FIRST) / (LAST - FIRST)) * (RIGHT - LEFT)
const y = (pay: number) => BASE - ((pay - LOW) / (HIGH - LOW)) * (BASE - TOP)
const path = (years: readonly number[]) =>
  "M" + years.map((year) => `${x(year).toFixed(1)} ${y(REAL_PAY[year]).toFixed(1)}`).join("L")

const before = path(YEARS.filter((year) => year <= TURN))
const after = path(YEARS.filter((year) => year >= TURN))

/** Halfway up the space while nothing is chosen. */
const handleY = computed(() => y(guess.value ?? (LOW + HIGH) / 2))

const labelY = computed(() => y(ANSWER) + (guess.value !== null && guess.value < ANSWER ? -14 : 34))

/* Dragging: the pay at the pointer's height, held inside the chart. */
const dragging = ref(false)
function drawTo(event: PointerEvent | MouseEvent) {
  const box = chart.value?.getBoundingClientRect()
  if (answered.value || !box?.height) return
  const at = ((event.clientY - box.top) / box.height) * 300
  const pay = LOW + ((BASE - at) / (BASE - TOP)) * (HIGH - LOW)
  guess.value = Math.round(Math.min(HIGH, Math.max(LOW, pay)))
}
function startDrag(event: PointerEvent) {
  dragging.value = true
  ;(event.currentTarget as Element).setPointerCapture?.(event.pointerId)
}
function drag(event: PointerEvent) {
  if (dragging.value) drawTo(event)
}

/* --- Words ---------------------------------------------------------------- */

const score = computed(() => scoreLine(guess.value))

const chartLabel =
  `Line chart of average weekly pay after rising prices. £${REAL_PAY[FIRST]} in ${FIRST}, ` +
  `£${REAL_PAY[TURN]} in ${TURN}, a low since then of £${REAL_PAY[LOWEST_YEAR]} in ${LOWEST_YEAR}, ` +
  `£${ANSWER} in ${LAST}. At the pace of ${FIRST} to ${TURN} it would have been £${PACE_2025}.`

const tableRows = YEARS.map((year) => ({
  Year: year,
  "Average weekly pay (£, 2015 prices)": REAL_PAY[year],
}))

const copyText = buildCopyText(PAGE_URL)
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
  <div class="pay">
    <header v-if="!answered">
      <h1 ref="heading" key="question" tabindex="-1" class="pay-question">
        Average pay was rising before {{ TURN }}. Where did it go next?
      </h1>
      <p class="pay-body">
        From {{ FIRST }} to {{ TURN }} average pay in Great Britain rose from £{{
          REAL_PAY[FIRST]
        }}
        to £{{ REAL_PAY[TURN] }} a week. Rising prices are already taken out, so more pounds means
        more shopping. Drag the end of the line to where you think it was in {{ LAST }}.
      </p>
    </header>
    <header v-else>
      <h1 ref="heading" key="answer" tabindex="-1" class="pay-answer">
        <span class="pay-number">£{{ ANSWER }}</span>
        a week in {{ LAST }}, with rising prices taken out
      </h1>
      <p class="pay-body">
        Average pay gained £{{ GAIN_BEFORE }} a week in the {{ TURN - FIRST }} years to {{ TURN }},
        and £{{ GAIN_AFTER }} in the {{ LAST - TURN }} years after. All are in 2015 prices.
      </p>
      <p class="pay-score">{{ score }}</p>
    </header>

    <svg
      ref="chart"
      class="pay-chart"
      :class="{ 'is-answered': answered }"
      viewBox="0 0 360 300"
      :role="answered ? 'img' : undefined"
      :aria-label="answered ? chartLabel : undefined"
      :aria-hidden="answered ? undefined : 'true'"
      @click="drawTo"
    >
      <g v-for="pay in GRID" :key="pay">
        <path class="pay-grid" :d="`M${LEFT} ${y(pay)}H${RIGHT}`" />
        <text class="pay-tick" :x="LEFT - 5" :y="y(pay) + 4" text-anchor="end">£{{ pay }}</text>
      </g>
      <text
        v-for="year in [FIRST, TURN, LAST]"
        :key="year"
        class="pay-tick"
        :x="x(year)"
        :y="BASE + 18"
        text-anchor="middle"
      >
        {{ year }}
      </text>

      <template v-if="answered">
        <path class="pay-pace" :d="`M${x(TURN)} ${y(REAL_PAY[TURN])}L${x(LAST)} ${y(PACE_2025)}`" />
        <path class="pay-real" :d="after" pathLength="1" />
        <circle class="pay-dot is-real" :cx="x(LAST)" :cy="y(ANSWER)" r="5" />
      </template>
      <path
        v-if="guess !== null"
        class="pay-guess-line"
        :d="`M${x(TURN)} ${y(REAL_PAY[TURN])}L${x(LAST)} ${handleY}`"
      />
      <path class="pay-line" :d="before" />
      <circle class="pay-dot" :cx="x(TURN)" :cy="y(REAL_PAY[TURN])" r="5" />

      <circle
        v-if="answered && guess !== null"
        class="pay-dot is-guess"
        :cx="x(LAST)"
        :cy="handleY"
        r="8"
      />
      <!-- On the side of the line away from the visitor's own. -->
      <text v-if="answered" class="pay-real-label" :x="x(LAST)" :y="labelY" text-anchor="end">
        £{{ ANSWER }}
      </text>
      <g
        v-if="!answered"
        class="pay-handle"
        :transform="`translate(${x(LAST)} ${handleY})`"
        @pointerdown="startDrag"
        @pointermove="drag"
        @pointerup="dragging = false"
        @pointercancel="dragging = false"
        @touchmove.prevent
      >
        <circle r="24" class="pay-touch" />
        <circle r="13" class="pay-knob" />
        <path d="M-4 -3L0 -7L4 -3M-4 3L0 7L4 3" class="pay-arrows" />
      </g>
    </svg>

    <section v-if="!answered" aria-label="Your guess">
      <output class="pay-guess" for="pay-slider">{{ guess === null ? "?" : `£${guess}` }}</output>
      <input
        id="pay-slider"
        class="pay-slider"
        type="range"
        :min="LOW"
        :max="HIGH"
        step="1"
        :value="guess ?? (LOW + HIGH) / 2"
        :aria-label="`Your guess: average weekly pay in ${LAST}, after rising prices`"
        :aria-valuetext="guess === null ? 'No guess yet' : `£${guess} a week`"
        @input="takeGuess"
        @click="takeGuess"
      />
      <p class="pay-ends" aria-hidden="true">
        <span>£{{ LOW }}</span
        ><span>£{{ HIGH }}</span>
      </p>
      <button type="button" class="pay-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p class="pay-note">
        Pay is before tax and includes bonuses. Every year is in 2015 prices. The scale starts at
        £{{ LOW }}. Your guess is not stored or sent.
      </p>
    </section>

    <section v-else aria-label="About these figures">
      <ul class="pay-key">
        <li class="is-real">What ONS measured</li>
        <li v-if="guess !== null" class="is-guess">The line you drew</li>
        <li class="is-pace">
          The same yearly gain as {{ FIRST }} to {{ TURN }}: £{{ PACE_2025 }} (our sum)
        </li>
      </ul>
      <p class="pay-verdict">
        Pay bought less each year until {{ LOWEST_YEAR }}, when it was £{{ REAL_PAY[LOWEST_YEAR] }}.
        It did not pass its {{ TURN }} level until {{ PASSED_YEAR }}.
      </p>

      <h2 class="pay-h2">The number on the payslip rose much faster</h2>
      <p class="pay-body">
        In the money of the day, average pay went from £{{ PAYSLIP[TURN] }} a week in {{ TURN }} to
        £{{ PAYSLIP[LAST] }} in {{ LAST }}. Prices rose {{ PRICE_RISE }}% over the same years.
      </p>
      <ul class="pay-rises" role="list">
        <li>
          <span>On the payslip</span>
          <span class="pay-rise"
            ><i :style="{ width: '100%' }"></i><b>+{{ PAYSLIP_RISE }}%</b></span
          >
        </li>
        <li class="is-real">
          <span>After rising prices</span>
          <span class="pay-rise"
            ><i :style="{ width: `${(REAL_RISE / PAYSLIP_RISE) * 100}%` }"></i
            ><b>+{{ REAL_RISE }}%</b></span
          >
        </li>
      </ul>

      <h2 class="pay-h2">Before you quote this</h2>
      <ul class="pay-care">
        <li>
          This is the average (mean) for employees in Great Britain, so very high pay lifts it. It
          leaves out self-employed people. After rising prices, the middle employee's pay grew less,
          by about 1% from
          {{ TURN }} to {{ LAST }}, on
          <router-link to="/charts/wage-stagnation">our chart of it</router-link>. That chart uses
          another survey, the whole UK and the CPI index.
        </li>
        <li>
          Pay is before tax and includes bonuses. The chart starts at £{{ LOW }}, not at zero, so
          each change looks larger than it would on a full scale.
        </li>
        <li>
          The average also moves when the mix of jobs changes, not only when people get a rise.
        </li>
        <li>
          The start year matters. {{ TURN }} was a high point: count from {{ LOWEST_YEAR }}, the
          lowest year after it, and the gain to {{ LAST }} is £{{ ANSWER - REAL_PAY[LOWEST_YEAR] }}
          a week.
        </li>
        <li>
          The dashed line is arithmetic, not a forecast: about £{{
            Math.round(GAIN_BEFORE / (TURN - FIRST))
          }}
          more each year, as from {{ FIRST }} to {{ TURN }}. It does not say pay could have kept
          that pace.
        </li>
        <li>
          Prices here are ONS's CPIH index, which includes home owners' housing costs. With the CPI
          index, which leaves those out, pay rose {{ REAL_RISE_CPI }}% from {{ TURN }} to
          {{ LAST }}, not {{ REAL_RISE }}%. ONS revises these figures. This page uses the pay
          release of 15 December 2026.
        </li>
      </ul>
      <AccessibleDataTable
        :rows="tableRows"
        :columns="['Year', 'Average weekly pay (£, 2015 prices)']"
        :numeric-columns="['Average weekly pay (£, 2015 prices)']"
        caption="Average weekly pay in Great Britain after rising prices, 2000 to 2025"
      />

      <div class="pay-actions">
        <button type="button" class="pay-link" @click="copyFigure">
          Copy the figures with their source
        </button>
        <span class="pay-copied" role="status">{{ copied }}</span>
        <button type="button" class="pay-link" @click="again">Ask me again</button>
      </div>
      <NextQuestion after="pay-since-2008" />
    </section>

    <footer class="pay-sources">
      <p>
        Source: <a :href="REAL_SOURCE.url">{{ REAL_SOURCE.name }}</a
        >. Accessed {{ ACCESSED }}.
      </p>
      <template v-if="answered">
        <p>
          Payslip figures: <a :href="PAYSLIP_SOURCE.url">{{ PAYSLIP_SOURCE.name }}</a
          >. Accessed {{ ACCESSED }}.
        </p>
        <p>
          Prices: <a :href="CPIH_SOURCE.url">{{ CPIH_SOURCE.name }}</a> and
          <a :href="CPI_SOURCE.url">{{ CPI_SOURCE.name }}</a
          >. Accessed {{ ACCESSED }}.
        </p>
      </template>
    </footer>
  </div>
</template>

<style scoped>
.pay {
  max-width: 640px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.pay :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.pay h1:focus {
  outline: none;
}
.pay-care a,
.pay-sources a {
  color: var(--wl-red);
  text-decoration: underline;
}
.pay-question,
.pay-answer,
.pay-guess,
.pay-h2 {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.pay-question {
  margin: 0 0 12px;
  font-size: clamp(26px, 7vw, 38px);
}
.pay-answer {
  margin: 0 0 12px;
  font-size: clamp(22px, 6vw, 32px);
}
.pay-number {
  display: block;
  margin-bottom: 8px;
  font-size: clamp(76px, 23vw, 120px);
  line-height: 0.9;
  color: var(--wl-red);
}
.pay-body,
.pay-score {
  margin: 0 0 12px;
  font-size: 17px;
  line-height: 1.55;
}
.pay-note {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.pay-verdict {
  margin: 16px 0 28px;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 19px;
  line-height: 1.45;
}
.pay-h2 {
  margin: 32px 0 10px;
  padding-top: 12px;
  border-top: 2px solid var(--wl-ink);
  font-size: 24px;
}

/* --- The chart --- */
.pay-chart {
  display: block;
  width: 100%;
  max-width: 440px;
  margin: 12px auto;
  cursor: pointer;
  user-select: none;
}
.pay-chart.is-answered {
  cursor: default;
}
.pay-grid {
  stroke: var(--wl-rule);
  stroke-width: 1;
}
.pay-tick {
  font-size: 12px;
  fill: var(--wl-ink-muted);
}
.pay-line,
.pay-real,
.pay-guess-line,
.pay-pace {
  fill: none;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.pay-line {
  stroke: var(--wl-ink);
}
.pay-guess-line {
  stroke: var(--wl-ink-muted);
  stroke-width: 3;
  stroke-dasharray: 1 7;
}
.pay-pace {
  stroke: var(--wl-ink-muted);
  stroke-width: 1.5;
  stroke-dasharray: 7 5;
}
.pay-real {
  stroke: var(--wl-red);
  stroke-dasharray: 1;
  animation: pay-draw 1.6s ease-in-out;
}
@keyframes pay-draw {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}
.pay-dot {
  fill: var(--wl-ink);
}
.pay-dot.is-real {
  fill: var(--wl-red);
}
/* A ring, so that a guess of exactly the answer still shows the red dot inside it. */
.pay-dot.is-guess {
  fill: none;
  stroke: var(--wl-ink-muted);
  stroke-width: 2.5;
}
.pay-real-label {
  font-size: 16px;
  font-weight: 700;
  fill: var(--wl-red);
  stroke: var(--wl-paper);
  stroke-width: 4;
  paint-order: stroke;
}
/* Dragging the handle draws; dragging anywhere else on the chart still scrolls the page. */
.pay-handle {
  touch-action: none;
  cursor: ns-resize;
}
.pay-touch {
  fill: transparent;
}
.pay-knob {
  fill: var(--wl-red);
}
.pay-arrows {
  fill: none;
  stroke: var(--wl-paper);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* --- Guess --- */
.pay-guess {
  display: block;
  font-size: 48px;
  text-align: center;
}
.pay-slider {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  accent-color: var(--wl-red);
  cursor: pointer;
}
.pay-ends {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.pay-go {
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

/* --- After the answer --- */
.pay-key {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 18px;
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
  font-size: 14px;
  line-height: 1.7;
}
.pay-key li::before {
  display: inline-block;
  width: 24px;
  margin-right: 7px;
  border-top: 4px solid var(--wl-red);
  vertical-align: middle;
  content: "";
}
.pay-key .is-guess::before {
  border-top: 4px dotted var(--wl-ink-muted);
}
.pay-key .is-pace::before {
  border-top: 2px dashed var(--wl-ink-muted);
}
.pay-rises {
  margin: 12px 0;
  padding: 0;
  list-style: none;
  font-size: 15px;
  color: var(--wl-ink);
}
.pay-rises li {
  margin-bottom: 10px;
}
/* Room at the end for the longest bar's label: the bars themselves must not shrink to fit it. */
.pay-rise {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-right: 60px;
}
.pay-rise i {
  flex: none;
  height: 22px;
  background: var(--wl-ink-muted);
}
.pay-rises .is-real i {
  background: var(--wl-red);
}
.pay-care {
  margin: 0 0 16px;
  padding-left: 20px;
  list-style: disc;
  font-size: 16px;
  line-height: 1.55;
}
.pay-care li {
  margin-bottom: 10px;
}
.pay-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin: 8px 0 12px;
}
.pay-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
.pay-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.pay-sources {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--wl-rule);
  font-size: 13px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
  overflow-wrap: anywhere;
}
.pay-sources p {
  margin: 0 0 6px;
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .pay-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
    color: #fff;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pay-real {
    animation: none;
  }
}
</style>
