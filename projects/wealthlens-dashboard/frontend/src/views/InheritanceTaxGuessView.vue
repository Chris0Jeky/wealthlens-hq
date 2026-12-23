<script setup lang="ts">
/**
 * InheritanceTaxGuessView: one question a visitor can answer in a minute.
 *
 * A hundred closed envelopes stand for a hundred deaths in the UK. Guess how many left an
 * estate that paid inheritance tax, then watch the envelopes sort themselves into three groups.
 * Two short beats follow: the share of deaths over the years, and the share of an estate that
 * goes in tax. The guess is not stored, sent or put in the address. Every figure and its source
 * is in src/utils/inheritanceTaxGuess.ts. Built on the same pattern as HundredChildrenView.
 *
 * Route: /tools/inheritance-tax-guess
 */
import { computed, nextTick, ref, useTemplateRef } from "vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import {
  AETR_BANDS,
  AVERAGE_RATE,
  copyText as buildCopyText,
  COUPLES_SOURCE,
  ENVELOPES,
  HEADLINE_RATE,
  HIGHEST,
  LATEST,
  LATEST_YEAR,
  LOWEST,
  NEXT_RELEASE,
  PENSION_SOURCE,
  percent,
  RATE_SOURCE,
  RELIEF_SOURCE,
  scoreLine,
  SHARE_SOURCE,
  WIDOWED_SHARE,
  YEARLY,
  yearlyLabel,
} from "@/utils/inheritanceTaxGuess"

const PAGE_URL = `${SITE_URL}/tools/inheritance-tax-guess`

usePageMeta({
  title: "Who pays inheritance tax?",
  description:
    "Of 100 people who die in the UK, how many leave an estate that pays inheritance tax? Guess, then see the HMRC figure. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("inheritance-tax-guess"),
})

const answered = ref(false)
/** Null until the visitor chooses, so the page never suggests a number. */
const guess = ref<number | null>(null)
const heading = useTemplateRef<HTMLElement>("heading")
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

/* --- The hundred envelopes ----------------------------------------------- */

/** Envelopes in a row: ten while guessing, twenty once sorted. */
const WIDE = 10
const SORTED_WIDE = 20
/** Row heights in hundredths of the field's width, and the height of a group label in px. */
const ROW = 8.6
const SORTED_ROW = 4.6
const LABEL = 30

type Tone = "none" | "picked" | "paid" | "sent" | "plain"

const GROUPS = [
  { tone: "paid", name: "Paid tax", count: ENVELOPES.paid },
  { tone: "sent", name: "Sent to HMRC, no tax due", count: ENVELOPES.sent },
  { tone: "plain", name: "Not reported to HMRC", count: ENVELOPES.plain },
] as const

/** Top of each group's label: hundredths of the field, then px. */
const groups = computed(() => {
  let y = 0
  return GROUPS.map((group, index) => {
    const placed = { ...group, y, px: index * LABEL }
    y += Math.ceil(group.count / SORTED_WIDE) * SORTED_ROW
    return placed
  })
})

const fieldHeight = computed(() => {
  if (!answered.value) return `${ROW * WIDE}cqw`
  const last = groups.value[groups.value.length - 1]
  const rows = Math.ceil(last.count / SORTED_WIDE)
  return `calc(${last.y + rows * SORTED_ROW}cqw + ${last.px + LABEL}px)`
})

interface Envelope {
  id: number
  tone: Tone
  style: Record<string, string | number>
}

const envelopes = computed<Envelope[]>(() => {
  if (!answered.value) {
    return Array.from({ length: 100 }, (_, id) => ({
      id,
      tone: guess.value !== null && id < guess.value ? "picked" : "none",
      style: {
        "--x": (id % WIDE) * (100 / WIDE),
        "--y": Math.floor(id / WIDE) * ROW,
        "--px": 0,
        "--size": 1,
        "--turn": id,
      },
    }))
  }
  const placed: Envelope[] = []
  for (const group of groups.value) {
    for (let n = 0; n < group.count; n++) {
      const id = placed.length
      placed.push({
        id,
        tone: group.tone,
        style: {
          "--x": (n % SORTED_WIDE) * (100 / SORTED_WIDE),
          "--y": group.y + Math.floor(n / SORTED_WIDE) * SORTED_ROW,
          "--px": group.px + LABEL - 6,
          "--size": 0.52,
          "--turn": id,
        },
      })
    }
  }
  return placed
})

/** Tapping the fifth envelope guesses five. The slider does the same for keyboards. */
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

/* --- Words and bars ------------------------------------------------------- */

const score = computed(() => scoreLine(guess.value))

const fieldLabel =
  "100 deaths in the UK, sorted by what happened to the estate. " +
  GROUPS.map((group) => `${group.name}: ${group.count}`).join(". ") +
  "."

/** The year bars run from nothing to the next whole percent above the highest year. */
const AXIS_MAX = Math.ceil(HIGHEST.taxedPct)
const barHeight = (value: number) => `${(value / AXIS_MAX) * 100}%`
const barKind = (year: string) =>
  year === LATEST_YEAR ? "last" : year === HIGHEST.year ? "high" : year === LOWEST.year ? "low" : ""

/** Rate bars are drawn against the 40% headline rate, so the gap is plain to see. */
const rateWidth = (rate: number) => `${(rate / HEADLINE_RATE) * 100}%`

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
  <div class="iht">
    <header v-if="!answered">
      <p class="iht-where">Each envelope stands for the estate of one person who died in the UK.</p>
      <h1 ref="heading" key="question" tabindex="-1" class="iht-question">
        Of 100 people who die in the UK, how many leave an estate that pays inheritance tax?
      </h1>
      <p id="iht-estate" class="iht-note">
        An estate is everything a person leaves: home, savings and belongings, less debts.
      </p>
    </header>
    <header v-else>
      <h1 ref="heading" key="answer" tabindex="-1" class="iht-answer">
        <span class="iht-number">{{ ENVELOPES.paid }}</span>
        of 100 deaths in the UK led to an inheritance tax charge
      </h1>
      <p class="iht-body">
        HMRC's figure is {{ percent(LATEST.taxed_pct) }}%, for deaths from 6 April 2023 to 5 April
        2024.
      </p>
      <p class="iht-score">{{ score }}</p>
    </header>

    <div class="iht-field-wrap">
      <div
        class="iht-field"
        :class="{ 'is-sorted': answered }"
        :style="{ height: fieldHeight }"
        :role="answered ? 'img' : undefined"
        :aria-label="answered ? fieldLabel : undefined"
        :aria-hidden="answered ? undefined : 'true'"
        @click="tapField"
      >
        <template v-if="answered">
          <p
            v-for="group in groups"
            :key="group.name"
            class="iht-group"
            :style="{ top: `calc(${group.y}cqw + ${group.px}px)` }"
          >
            <span>{{ group.name }}</span
            ><b>{{ group.count }}</b>
          </p>
        </template>
        <svg
          v-for="envelope in envelopes"
          :key="envelope.id"
          class="iht-envelope"
          :class="`is-${envelope.tone}`"
          :style="envelope.style"
          viewBox="0 -2 24 20"
        >
          <rect class="iht-body-shape" x="1" y="3" width="22" height="14" />
          <path class="iht-shut" d="M1 3L12 11L23 3" />
          <path class="iht-open" d="M1 3L12 -1.5L23 3M5 8H19M5 12H14" />
          <circle class="iht-seal" cx="12" cy="11" r="3.2" />
        </svg>
      </div>
    </div>

    <section v-if="!answered" aria-label="Your guess">
      <output class="iht-guess" for="iht-slider">{{ guess ?? "?" }}</output>
      <input
        id="iht-slider"
        class="iht-slider"
        type="range"
        min="0"
        max="100"
        step="1"
        :value="guess ?? 50"
        aria-label="Your guess, out of 100 deaths"
        aria-describedby="iht-estate"
        :aria-valuetext="guess === null ? 'No guess yet' : `${guess} of 100`"
        @input="takeGuess"
        @click="takeGuess"
      />
      <p class="iht-ends" aria-hidden="true"><span>none</span><span>all 100</span></p>
      <button type="button" class="iht-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p class="iht-note">Tap an envelope or move the slider. Your guess is not stored or sent.</p>
    </section>

    <section v-else aria-label="About these figures">
      <p class="iht-verdict">
        This counts deaths, not families. Married couples and civil partners can normally leave
        everything to each other with no tax <a :href="COUPLES_SOURCE.url">(GOV.UK)</a>. The estates
        of widowed people paid {{ WIDOWED_SHARE }}% of the tax.
      </p>

      <h2 class="iht-h2">Has it always been so few?</h2>
      <p class="iht-body">
        Since {{ YEARLY[0].year }}, no year has gone above {{ percent(HIGHEST.taxedPct) }}% of
        deaths. The latest figure is the highest since {{ HIGHEST.year }}. The share of deaths that
        led to a charge, year by year:
      </p>
      <div class="iht-years" role="img" :aria-label="yearlyLabel()">
        <div
          v-for="row in YEARLY"
          :key="row.year"
          class="iht-year"
          :class="barKind(row.year) && `is-${barKind(row.year)}`"
          aria-hidden="true"
        >
          <span class="iht-bar" :style="{ height: barHeight(row.taxedPct) }">
            <span v-if="row.year === HIGHEST.year || row.year === LATEST_YEAR" class="iht-value"
              >{{ percent(row.taxedPct) }}%</span
            >
          </span>
        </div>
      </div>
      <p class="iht-axis" aria-hidden="true">
        <span>{{ YEARLY[0].year }}</span
        ><span>{{ LATEST_YEAR }}</span>
      </p>
      <ul class="iht-key">
        <li class="is-high">
          Highest year: {{ percent(HIGHEST.taxedPct) }}% in {{ HIGHEST.year }}
        </li>
        <li class="is-low">Lowest year: {{ percent(LOWEST.taxedPct) }}% in {{ LOWEST.year }}</li>
        <li class="is-last">Latest year: {{ percent(LATEST.taxed_pct) }}% in {{ LATEST_YEAR }}</li>
      </ul>

      <h2 class="iht-h2">What share of the estate goes in tax?</h2>
      <p class="iht-body">
        The tax rate is {{ HEADLINE_RATE }}%, but tax-free allowances, exemptions and reliefs come
        off first. As a share of the whole estate, HMRC's average for the estates that paid was
        {{ AVERAGE_RATE }}%.
      </p>
      <ul class="iht-rates" role="list">
        <li class="is-headline">
          <span class="iht-rate-name">The headline rate</span>
          <span class="iht-rate-line"
            ><span class="iht-rate-bar" :style="{ width: rateWidth(HEADLINE_RATE) }"></span
            ><b>{{ HEADLINE_RATE }}%</b></span
          >
        </li>
        <li class="is-average">
          <span class="iht-rate-name">Average for every estate that paid</span>
          <span class="iht-rate-line"
            ><span class="iht-rate-bar" :style="{ width: rateWidth(AVERAGE_RATE) }"></span
            ><b>{{ AVERAGE_RATE }}%</b></span
          >
        </li>
      </ul>
      <h3 class="iht-h3">By size of estate, for the estates that paid</h3>
      <ul class="iht-rates" role="list">
        <li v-for="band in AETR_BANDS" :key="band.estate">
          <span class="iht-rate-name">{{ band.estate }}</span>
          <span class="iht-rate-line"
            ><span class="iht-rate-bar" :style="{ width: rateWidth(band.rate) }"></span
            ><b>{{ band.rate }}%</b></span
          >
        </li>
      </ul>
      <p class="iht-body">
        The share is highest for estates of £2 million to £7.5 million. It is lower for the largest
        estates because, HMRC says, they often make greater use of exemptions and reliefs for their
        size, such as business property relief. HMRC gives no figure in words for estates between
        £400,000 and £1 million, where it says the share rises gradually.
      </p>

      <h2 class="iht-h2">Before you quote this</h2>
      <ul class="iht-care">
        <li>
          Since January 2022 most estates that owe nothing no longer need to report. So the
          {{ ENVELOPES.sent }} and the {{ ENVELOPES.plain }} cannot be compared with years before
          2022-23. The {{ ENVELOPES.paid }} can be.
        </li>
        <li>
          These deaths were in {{ LATEST_YEAR }}. The rules have changed since, and will change
          again. For deaths from 6 April 2026, full relief for farms and businesses stops at £2.5
          million a person, plus any part a late husband, wife or civil partner did not use, with
          half relief above that <a :href="RELIEF_SOURCE.url">(GOV.UK)</a>. For deaths from 6 April
          2027, most unused pensions count as part of the estate. The government estimates that up
          to 10,500 more estates will pay in 2027-28 and that up to about 38,500 will pay more
          <a :href="PENSION_SOURCE.url">(GOV.UK)</a>. It says to treat both numbers as a maximum. It
          also says: "Most estates will continue to have no Inheritance Tax liability after 6 April
          2027."
        </li>
        <li>These are UK figures. HMRC rounds them to three significant figures.</li>
        <li>HMRC's next release is scheduled for {{ NEXT_RELEASE }}.</li>
      </ul>

      <div class="iht-actions">
        <button type="button" class="iht-link" @click="copyFigure">
          Copy the figures with their source
        </button>
        <span class="iht-copied" role="status">{{ copied }}</span>
        <button type="button" class="iht-link" @click="again">Ask me again</button>
      </div>
      <p class="iht-body">
        Next:
        <router-link to="/tools/middle-household"
          >guess what the household in the middle has</router-link
        >, or <router-link to="/charts/inheritance-tax">see the inheritance tax chart</router-link>.
      </p>

      <footer class="iht-sources">
        <p>Sources, all accessed {{ SHARE_SOURCE.accessed }}:</p>
        <ul>
          <li>
            Share of deaths, by year: <a :href="SHARE_SOURCE.url">{{ SHARE_SOURCE.name }}</a
            >.
          </li>
          <li>
            Share of the estate paid in tax, and share paid by widowed people's estates (section
            7.3): <a :href="RATE_SOURCE.url">{{ RATE_SOURCE.name }}</a
            >. HMRC gives the rates by size of estate in words, not in a table.
          </li>
          <li>
            Couples: <a :href="COUPLES_SOURCE.url">{{ COUPLES_SOURCE.name }}</a
            >.
          </li>
          <li>
            Relief for farms and businesses:
            <a :href="RELIEF_SOURCE.url">{{ RELIEF_SOURCE.name }}</a
            >.
          </li>
          <li>
            Unused pensions: <a :href="PENSION_SOURCE.url">{{ PENSION_SOURCE.name }}</a
            >.
          </li>
        </ul>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.iht {
  max-width: 640px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.iht :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.iht h1:focus {
  outline: none;
}
.iht a {
  color: var(--wl-red);
  text-decoration: underline;
}
.iht-question,
.iht-answer,
.iht-guess,
.iht-h2 {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.iht-question {
  margin: 0 0 12px;
  font-size: clamp(26px, 7vw, 38px);
}
.iht-answer {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 0 0 10px;
  font-size: clamp(22px, 6vw, 32px);
}
.iht-number {
  font-size: clamp(88px, 26vw, 132px);
  line-height: 0.85;
  color: var(--wl-red);
}
.iht-where,
.iht-body,
.iht-score {
  margin: 0 0 12px;
  font-size: 17px;
  line-height: 1.55;
}
.iht-note {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.iht-verdict {
  margin: 16px 0 28px;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 19px;
  line-height: 1.45;
}
.iht-h2 {
  margin: 32px 0 10px;
  padding-top: 12px;
  border-top: 2px solid var(--wl-ink);
  font-size: 24px;
}
.iht-h3 {
  margin: 18px 0 8px;
  font-size: 15px;
  color: var(--wl-ink);
}

/* --- The hundred --- */
.iht-field-wrap {
  max-width: 420px;
  margin: 18px auto;
  container-type: inline-size;
}
.iht-field {
  position: relative;
  cursor: pointer;
  transition: height 0.9s cubic-bezier(0.3, 0, 0.1, 1);
}
.iht-field.is-sorted {
  cursor: default;
}
.iht-envelope {
  position: absolute;
  top: 0;
  left: 0;
  width: 10cqw;
  height: 8.34cqw;
  padding: 0.6cqw;
  overflow: visible;
  transform-origin: 0 0;
  transform: translate(calc(var(--x) * 1cqw), calc(var(--y) * 1cqw + var(--px) * 1px))
    scale(var(--size));
  fill: transparent;
  stroke: var(--wl-ink-muted);
  stroke-width: 1.3;
  stroke-linejoin: round;
  transition:
    transform 0.9s cubic-bezier(0.3, 0, 0.1, 1) calc(var(--turn) * 5ms),
    stroke 0.25s;
}
.iht-envelope path,
.iht-envelope rect {
  fill: none;
}
.iht-seal {
  display: none;
  fill: var(--wl-red);
  stroke: none;
}
.iht-open {
  display: none;
}
.iht-envelope.is-picked,
.iht-envelope.is-paid {
  stroke: var(--wl-red);
}
.iht-envelope.is-picked .iht-seal,
.iht-envelope.is-paid .iht-seal {
  display: inline;
}
.iht-envelope.is-sent {
  stroke: var(--wl-ink);
}
.iht-envelope.is-sent .iht-shut {
  display: none;
}
.iht-envelope.is-sent .iht-open {
  display: inline;
}
.iht-group {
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
.iht-guess {
  display: block;
  margin: 0;
  font-size: 56px;
  text-align: center;
}
.iht-slider {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  accent-color: var(--wl-red);
  cursor: pointer;
}
.iht-ends {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.iht-go {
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

/* --- Share of deaths by year --- */
.iht-years {
  display: grid;
  grid-template-columns: repeat(23, 1fr);
  gap: 2px;
  align-items: end;
  height: 150px;
  margin-top: 30px;
  border-bottom: 2px solid var(--wl-ink);
}
.iht-year {
  position: relative;
  display: flex;
  align-items: flex-end;
  height: 100%;
}
.iht-bar {
  position: relative;
  display: block;
  width: 100%;
  background: var(--wl-ink-muted);
}
.iht-year.is-high .iht-bar {
  background: var(--wl-ink);
}
.iht-year.is-low .iht-bar {
  border: 2px solid var(--wl-ink);
  background: var(--wl-paper);
}
.iht-year.is-last .iht-bar {
  background: var(--wl-red);
}
.iht-value {
  position: absolute;
  bottom: 100%;
  left: 50%;
  padding-bottom: 3px;
  transform: translateX(-50%);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--wl-ink);
}
.iht-year.is-last .iht-value {
  right: 0;
  left: auto;
  transform: none;
  color: var(--wl-red);
}
.iht-axis {
  display: flex;
  justify-content: space-between;
  margin: 4px 0 10px;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.iht-key {
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
  font-size: 14px;
  line-height: 1.7;
}
.iht-key li {
  display: flex;
  align-items: center;
  gap: 8px;
}
.iht-key li::before {
  flex: none;
  width: 12px;
  height: 12px;
  border: 2px solid var(--wl-ink);
  content: "";
  box-sizing: border-box;
}
.iht-key .is-high::before {
  background: var(--wl-ink);
}
.iht-key .is-low::before {
  background: var(--wl-paper);
}
.iht-key .is-last::before {
  border-color: var(--wl-red);
  background: var(--wl-red);
}

/* --- Share of the estate --- */
.iht-rates {
  margin: 12px 0;
  padding: 0;
  list-style: none;
}
.iht-rates li {
  margin: 0 0 10px;
}
.iht-rate-name {
  display: block;
  font-size: 15px;
  line-height: 1.3;
  color: var(--wl-ink);
}
/* Room at the end for the longest bar's label: the bars themselves must not shrink to fit it. */
.iht-rate-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-right: 48px;
}
.iht-rate-bar {
  display: block;
  flex: none;
  height: 18px;
  background: var(--wl-ink-muted);
}
.iht-rate-line b {
  font-size: 15px;
  color: var(--wl-ink);
}
.iht-rates .is-headline .iht-rate-bar {
  border: 2px dashed var(--wl-ink);
  background: none;
  box-sizing: border-box;
}
.iht-rates .is-average .iht-rate-bar {
  background: var(--wl-red);
}

/* --- Care, actions, sources --- */
.iht-care {
  margin: 0 0 16px;
  padding-left: 20px;
  list-style: disc;
  font-size: 16px;
  line-height: 1.55;
}
.iht-care li {
  margin-bottom: 10px;
}
.iht-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin: 8px 0 12px;
}
.iht-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
.iht-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.iht-sources {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--wl-rule);
  font-size: 13px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
  overflow-wrap: anywhere;
}
.iht-sources p {
  margin: 0 0 6px;
}
.iht-sources ul {
  margin: 0;
  padding-left: 18px;
  list-style: disc;
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .iht-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
    color: #fff;
  }
}

@media (prefers-reduced-motion: reduce) {
  .iht-envelope,
  .iht-field {
    transition: none;
  }
}
</style>
