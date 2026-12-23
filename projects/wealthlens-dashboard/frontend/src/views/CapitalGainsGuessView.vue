<script setup lang="ts">
/**
 * CapitalGainsGuessView: one question a visitor can answer in a minute.
 *
 * A hundred coins stand for all the gains of the people who paid capital gains tax, and two
 * hundred small figures for the people. The visitor moves coins between the one person with the
 * largest gains and the other 199, then sees how HMRC's figures share them out. The guess is not
 * stored, sent or put in the address. Every figure and its source is in
 * src/utils/capitalGainsGuess.ts. Built on the same pattern as InheritanceTaxGuessView.
 *
 * Route: /tools/capital-gains-guess
 */
import { computed, nextTick, ref, useTemplateRef } from "vue"
import NextQuestion from "@/components/NextQuestion.vue"
import { usePageMeta } from "@/composables/usePageMeta"
import { SITE_URL } from "@/constants/site"
import { questionShare } from "@/config/questions"
import {
  ACCESSED,
  ALL_GAINS,
  ALL_PEOPLE,
  ANSWER,
  billions,
  COMMENTARY_SOURCE,
  copyText as buildCopyText,
  GROUPS,
  HIGHEST_SHARE,
  HOME_SOURCE,
  LOWEST_SHARE,
  NEXT_RELEASE,
  PEOPLE,
  percent,
  POUNDS,
  RULES_SOURCE,
  scoreLine,
  TABLE_SOURCE,
  TAX_POUNDS,
  TOP_GAINS,
  TOP_PEOPLE,
  topShare,
  TRUSTS,
  WITH_TRUSTS,
  YEAR,
  YEARLY,
} from "@/utils/capitalGainsGuess"

const PAGE_URL = `${SITE_URL}/tools/capital-gains-guess`

usePageMeta({
  title: "Who makes the capital gains?",
  description:
    "Of every £100 gained by people who paid capital gains tax, how much went to the 1 in 200 who gained most? Guess, then see the HMRC figure. One question, one minute.",
  url: PAGE_URL,
  ...questionShare("capital-gains-guess"),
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

/* --- The coins and the people, in units of a drawing 360 wide ----------- */

/** Space for one coin, and for one figure. Every coin and every figure is the same size. */
const COIN = 16
const FIGURE_X = 8
const FIGURE_Y = 11
/** The line the piles stand on. The people stand under it. */
const BASE = 190
/** Lower once the size of the gains is printed above them. */
const crowdTop = computed(() => (answered.value ? 238 : 224))

interface Pile {
  key: "top" | "middle" | "small" | "rest"
  people: number
  pounds: number
  /** Left edge, and coins in a row. A row of coins is as wide as a row of people. */
  left: number
  wide: number
  who: string
  size: string
}

const piles = computed<Pile[]>(() => {
  if (answered.value) {
    return GROUPS.map((group, index) => ({
      ...group,
      left: 12 + index * 120,
      wide: 6,
      who: group.people === 1 ? "1 person" : `${group.people} people`,
    }))
  }
  const top = guess.value ?? 0
  const rest = guess.value === null ? 0 : POUNDS - top
  return [
    { key: "top", people: 1, pounds: top, left: 10, wide: 10, who: "1 person", size: "" },
    {
      key: "rest",
      people: PEOPLE - 1,
      pounds: rest,
      left: 190,
      wide: 10,
      who: `the other ${PEOPLE - 1}`,
      size: "",
    },
  ]
})

const middle = (pile: Pile) => pile.left + (pile.wide * COIN) / 2
const pileTop = (pile: Pile) => BASE - Math.ceil(pile.pounds / pile.wide) * COIN

interface Coin {
  id: number
  tone: Pile["key"] | "none"
  x: number
  y: number
}

/**
 * Coins keep their number when they move, so the browser can slide them. The second pile is
 * filled from coin 100 down, so moving the slider by £1 moves one coin.
 */
const coins = computed<Coin[]>(() => {
  if (!answered.value && guess.value === null) {
    return Array.from({ length: POUNDS }, (_, id) => ({
      id,
      tone: "none",
      x: 20 + ((id % 20) + 0.5) * COIN,
      y: 64 + (Math.floor(id / 20) + 0.5) * COIN,
    }))
  }
  const placed: Coin[] = []
  let first = 0
  for (const pile of piles.value) {
    for (let n = 0; n < pile.pounds; n++) {
      placed.push({
        id: pile.key === "rest" ? POUNDS - 1 - n : first + n,
        tone: pile.key,
        x: pile.left + ((n % pile.wide) + 0.5) * COIN,
        y: BASE - (Math.floor(n / pile.wide) + 0.5) * COIN,
      })
    }
    first += pile.pounds
  }
  return placed.sort((a, b) => a.id - b.id)
})

/** Everyone in one pile's crowd as a single path: a head and shoulders each. */
function crowd(pile: Pile) {
  const perRow = (pile.wide * COIN) / FIGURE_X
  const left = pile.people === 1 ? middle(pile) - FIGURE_X / 2 : pile.left
  return Array.from({ length: pile.people }, (_, n) => {
    const x = left + (n % perRow) * FIGURE_X + FIGURE_X / 2
    const y = crowdTop.value + Math.floor(n / perRow) * FIGURE_Y
    return `M${x - 1.8} ${y}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M${x - 3} ${y + 7}v-1.7a3 3 0 0 1 6 0v1.7z`
  }).join("")
}

/* --- Words and bars ------------------------------------------------------- */

const score = computed(() => scoreLine(guess.value))

const pictureLabel =
  `£${POUNDS} of capital gains shared between ${PEOPLE} people who paid the tax. ` +
  GROUPS.map(
    ({ people, pounds, size }) =>
      `${people} ${people === 1 ? "person" : "people"} with gains of ${size}: £${pounds}`,
  ).join(". ") +
  "."

const barWidth = (value: number) => `${value}%`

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
  <div class="cgg">
    <header v-if="!answered">
      <h1 ref="heading" key="question" tabindex="-1" class="cgg-question">
        Of every £{{ POUNDS }} gained by people who paid capital gains tax, how much went to the
        1&nbsp;in&nbsp;{{ PEOPLE }}
        who gained most?
      </h1>
      <p id="cgg-what" class="cgg-body">
        A capital gain is the profit on selling something that went up in value, such as shares, a
        business or a second home. Picture the people who paid tax on theirs as {{ PEOPLE }} people,
        and their gains as {{ POUNDS }} pound coins.
      </p>
    </header>
    <header v-else>
      <h1 ref="heading" key="answer" tabindex="-1" class="cgg-answer">
        <span class="cgg-number">£{{ ANSWER }}</span>
        of every £{{ POUNDS }} went to the 1&nbsp;in&nbsp;{{ PEOPLE }} who gained most
      </h1>
      <p class="cgg-body">
        In the tax year {{ YEAR }}, {{ ALL_PEOPLE }},000 people paid capital gains tax. About
        {{ TOP_PEOPLE }},000 of them had gains of £5 million or more each. Together those made
        {{ billions(TOP_GAINS) }} of the {{ billions(ALL_GAINS) }}.
      </p>
      <p class="cgg-score">{{ score }}</p>
    </header>

    <svg
      class="cgg-picture"
      :viewBox="`0 0 360 ${answered ? 336 : 332}`"
      :role="answered ? 'img' : undefined"
      :aria-label="answered ? pictureLabel : undefined"
      :aria-hidden="answered ? undefined : 'true'"
    >
      <circle
        v-for="coin in coins"
        :key="coin.id"
        class="cgg-coin"
        :class="`is-${coin.tone}`"
        :style="{ transform: `translate(${coin.x}px, ${coin.y}px)`, '--turn': coin.id }"
        r="6.6"
      />
      <g v-for="pile in piles" :key="pile.key" :class="`is-${pile.key}`">
        <path class="cgg-ground" :d="`M${pile.left} ${BASE + 1}h${pile.wide * COIN}`" />
        <text
          v-if="answered || guess !== null"
          class="cgg-pounds"
          :x="middle(pile)"
          :y="pileTop(pile) - 7"
          text-anchor="middle"
        >
          £{{ pile.pounds }}
        </text>
        <text class="cgg-who" :x="middle(pile)" :y="BASE + 18" text-anchor="middle">
          {{ pile.who }}
        </text>
        <text class="cgg-size" :x="middle(pile)" :y="BASE + 33" text-anchor="middle">
          {{ pile.size }}
        </text>
        <path class="cgg-crowd" :d="crowd(pile)" />
      </g>
    </svg>

    <section v-if="!answered" aria-label="Your guess">
      <output class="cgg-guess" for="cgg-slider">{{ guess === null ? "?" : `£${guess}` }}</output>
      <input
        id="cgg-slider"
        class="cgg-slider"
        type="range"
        min="0"
        :max="POUNDS"
        step="1"
        :value="guess ?? POUNDS / 2"
        :aria-label="`Your guess: how much of every £${POUNDS} went to the 1 in ${PEOPLE} who gained most`"
        aria-describedby="cgg-what"
        :aria-valuetext="guess === null ? 'No guess yet' : `£${guess} of £${POUNDS}`"
        @input="takeGuess"
        @click="takeGuess"
      />
      <p class="cgg-ends" aria-hidden="true">
        <span>none of it</span><span>all £{{ POUNDS }}</span>
      </p>
      <button type="button" class="cgg-go" @click="reveal">
        {{ guess === null ? "Show me without a guess" : "Show me" }}
      </button>
      <p class="cgg-note">
        Move the slider to share out the coins. Your guess is not stored or sent.
      </p>
    </section>

    <section v-else aria-label="About these figures">
      <p class="cgg-note">
        Under each pile: how many of the {{ PEOPLE }} people, and how much each of them gained in
        the year.
      </p>
      <p class="cgg-verdict">
        The same 1 in {{ PEOPLE }} also paid £{{ TAX_POUNDS }} of every £100 of the tax.
      </p>

      <h2 class="cgg-h2">Is it like this every year?</h2>
      <p class="cgg-body">
        HMRC's table goes back four years. In each of them, people with gains of £5 million or more
        made between {{ percent(LOWEST_SHARE) }}% and {{ percent(HIGHEST_SHARE) }}% of the gains:
      </p>
      <ul class="cgg-years" role="list">
        <li v-for="row in YEARLY" :key="row.year" :class="{ 'is-latest': row.year === YEAR }">
          <span class="cgg-year-name">{{ row.year }}, of {{ billions(row.all) }}</span>
          <span class="cgg-year-line"
            ><span class="cgg-year-track"
              ><span class="cgg-year-bar" :style="{ width: barWidth(topShare(row)) }"></span></span
            ><b>{{ percent(topShare(row)) }}%</b></span
          >
        </li>
      </ul>
      <p class="cgg-body">
        The total moves much more than the share. HMRC gives several reasons for the jump in
        {{ YEAR }}. One is that some people sold sooner: there was public speculation that the tax
        rates would rise, and the main rates did go up on 30 October 2024
        <a :href="COMMENTARY_SOURCE.url">(HMRC)</a>.
      </p>

      <h2 class="cgg-h2">What this leaves out</h2>
      <ul class="cgg-care">
        <li>
          <b>Gains nobody has cashed in.</b> A gain counts when the thing is sold or given away.
          Until then its rise in value is not in these figures.
        </li>
        <li>
          <b>Gains with no tax to pay.</b> What is held in
          <a :href="RULES_SOURCE.url">an ISA</a> has none. It is usually the same for a person's
          <a :href="HOME_SOURCE.url">only home</a>, and for people whose gains in the year fit
          inside the tax-free allowance of £3,000.
        </li>
        <li>
          <b>Trusts.</b> HMRC counts {{ TRUSTS.count }},000 of them separately, with
          {{ billions(TRUSTS.gains) }} of gains. With them added, those with £5 million or more
          still have £{{ WITH_TRUSTS }} of every £{{ POUNDS }}.
        </li>
        <li>
          <b>Whether it is the same people each year.</b> A business built over many years and sold
          once shows up as one very large gain in one year. The table does not say how many of the
          {{ TOP_PEOPLE }},000 had gains like this before.
        </li>
      </ul>

      <h2 class="cgg-h2">Before you quote this</h2>
      <ul class="cgg-care">
        <li>
          This is 1 in {{ PEOPLE }} of the people who paid capital gains tax, not of everybody.
        </li>
        <li>
          HMRC gives the number of people in thousands, so its {{ TOP_PEOPLE }},000 can be anything
          from 2,500 to 3,500. "1 in {{ PEOPLE }}" stands for something between about 1 in 160 and 1
          in 220. The £{{ ANSWER }} does not depend on that.
        </li>
        <li>
          Gains are after losses, but before the tax-free allowance is taken off. So a small part of
          each £100 was not taxed.
        </li>
        <li>
          The figures for {{ YEAR }} are provisional. HMRC's next release is due in
          {{ NEXT_RELEASE }}.
        </li>
      </ul>

      <div class="cgg-actions">
        <button type="button" class="cgg-link" @click="copyFigure">
          Copy the figures with their source
        </button>
        <span class="cgg-copied" role="status">{{ copied }}</span>
        <button type="button" class="cgg-link" @click="again">Ask me again</button>
      </div>
      <p class="cgg-body">
        You can also
        <router-link to="/charts/cgt-concentration">see all 13 sizes of gain in a chart</router-link
        >.
      </p>
      <NextQuestion after="capital-gains-guess" />
    </section>

    <footer class="cgg-sources">
      <p>
        Source: <a :href="TABLE_SOURCE.url">{{ TABLE_SOURCE.name }}</a
        >, sheet 2.1a, individuals, {{ YEAR }}. Accessed {{ ACCESSED }}.
      </p>
      <template v-if="answered">
        <p>
          Trusts: sheet 2.1b. Earlier years: sheets 2.2a, 2.3 and 2.4. The groups of
          {{ PEOPLE }} and the shares of £{{ POUNDS }} are our sums from HMRC's numbers.
        </p>
        <p>
          Reasons for the jump: <a :href="COMMENTARY_SOURCE.url">{{ COMMENTARY_SOURCE.name }}</a
          >. Accessed {{ ACCESSED }}.
        </p>
        <p>
          What is taxed: <a :href="RULES_SOURCE.url">{{ RULES_SOURCE.name }}</a> and
          <a :href="HOME_SOURCE.url">{{ HOME_SOURCE.name }}</a
          >. Accessed {{ ACCESSED }}.
        </p>
      </template>
    </footer>
  </div>
</template>

<style scoped>
.cgg {
  max-width: 640px;
  margin: 0 auto;
  padding: 28px 16px 64px;
  color: var(--wl-ink-body);
}
.cgg :focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.cgg h1:focus {
  outline: none;
}
.cgg-body a,
.cgg-care a,
.cgg-sources a {
  color: var(--wl-red);
  text-decoration: underline;
}
.cgg-question,
.cgg-answer,
.cgg-guess,
.cgg-h2 {
  font-family: var(--wl-serif);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.12;
  color: var(--wl-ink);
}
.cgg-question {
  margin: 0 0 12px;
  font-size: clamp(26px, 7vw, 38px);
}
.cgg-answer {
  margin: 0 0 12px;
  font-size: clamp(22px, 6vw, 32px);
}
.cgg-number {
  display: block;
  margin-bottom: 8px;
  font-size: clamp(76px, 23vw, 120px);
  line-height: 0.9;
  color: var(--wl-red);
}
.cgg-body,
.cgg-score {
  margin: 0 0 12px;
  font-size: 17px;
  line-height: 1.55;
}
.cgg-note {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
}
.cgg-verdict {
  margin: 16px 0 28px;
  padding: 14px 16px;
  border-left: 4px solid var(--wl-ink);
  background: var(--wl-card);
  color: var(--wl-ink);
  font-size: 19px;
  line-height: 1.45;
}
.cgg-h2 {
  margin: 32px 0 10px;
  padding-top: 12px;
  border-top: 2px solid var(--wl-ink);
  font-size: 24px;
}

/* --- The coins and the people --- */
.cgg-picture {
  display: block;
  width: 100%;
  max-width: 440px;
  margin: 12px auto;
}
/* On a low, wide screen: the coins and the slider that moves them in one view. */
@media (min-width: 760px) and (max-height: 900px) {
  .cgg-picture {
    max-width: 330px;
  }
}
.cgg-coin {
  fill: var(--wl-paper);
  stroke: var(--wl-ink-muted);
  stroke-width: 1.4;
  transition:
    transform 0.35s ease-out,
    fill 0.35s;
}
[role="img"] .cgg-coin {
  transition:
    transform 0.9s cubic-bezier(0.3, 0, 0.1, 1) calc(var(--turn) * 6ms),
    fill 0.35s;
}
.cgg-coin.is-top {
  fill: var(--wl-red);
  stroke: var(--wl-red);
}
.cgg-coin.is-middle {
  fill: var(--wl-ink-muted);
}
.cgg-coin.is-small {
  fill: var(--wl-ink);
  stroke: var(--wl-ink);
}
.cgg-ground {
  stroke: var(--wl-ink);
  stroke-width: 2;
}
.cgg-pounds {
  font-size: 20px;
  font-weight: 700;
  fill: var(--wl-ink);
}
.is-top .cgg-pounds {
  fill: var(--wl-red);
}
.cgg-who {
  font-size: 14px;
  font-weight: 600;
  fill: var(--wl-ink);
}
.cgg-size {
  font-size: 12.5px;
  fill: var(--wl-ink-muted);
}
.cgg-crowd {
  fill: var(--wl-ink-muted);
}
.is-top .cgg-crowd {
  fill: var(--wl-red);
}
.is-small .cgg-crowd {
  fill: var(--wl-ink);
}

/* --- Guess --- */
.cgg-guess {
  display: block;
  font-size: 48px;
  text-align: center;
}
.cgg-slider {
  display: block;
  width: 100%;
  height: 48px;
  margin: 0;
  accent-color: var(--wl-red);
  cursor: pointer;
}
.cgg-ends {
  display: flex;
  justify-content: space-between;
  margin: 0;
  font-size: 13px;
  color: var(--wl-ink-muted);
}
.cgg-go {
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

/* --- Year by year --- */
.cgg-years {
  margin: 12px 0;
  padding: 0;
  list-style: none;
}
.cgg-years li {
  margin: 0 0 10px;
}
.cgg-year-name {
  display: block;
  font-size: 15px;
  line-height: 1.3;
  color: var(--wl-ink);
}
.cgg-year-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
/* The outline is all the gains of the year, the filled part the share of the largest. */
.cgg-year-track {
  flex: 1;
  height: 18px;
  border: 1px solid var(--wl-ink-muted);
}
.cgg-year-bar {
  display: block;
  height: 100%;
  background: var(--wl-ink-muted);
}
.is-latest .cgg-year-bar {
  background: var(--wl-red);
}
.cgg-year-line b {
  min-width: 48px;
  font-size: 15px;
  color: var(--wl-ink);
}

/* --- Care, actions, sources --- */
.cgg-care {
  margin: 0 0 16px;
  padding-left: 20px;
  list-style: disc;
  font-size: 16px;
  line-height: 1.55;
}
.cgg-care li {
  margin-bottom: 10px;
}
.cgg-care b {
  color: var(--wl-ink);
}
.cgg-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 20px;
  margin: 8px 0 12px;
}
.cgg-link {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wl-red);
  font-size: 15px;
  text-decoration: underline;
  cursor: pointer;
}
.cgg-copied {
  font-size: 14px;
  color: var(--wl-ink-muted);
}
.cgg-sources {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--wl-rule);
  font-size: 13px;
  line-height: 1.5;
  color: var(--wl-ink-muted);
  overflow-wrap: anywhere;
}
.cgg-sources p {
  margin: 0 0 6px;
}

/* Touch screens keep :hover after a tap, so it is for pointers that can hover. */
@media (hover: hover) {
  .cgg-go:hover {
    border-color: var(--wl-red-deep);
    background: var(--wl-red-deep);
    color: #fff;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cgg-coin,
  [role="img"] .cgg-coin {
    transition: none;
  }
}
</style>
