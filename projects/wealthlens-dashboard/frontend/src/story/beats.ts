/**
 * The script of the hundred-households story: what each step says, what the scene
 * shows while it says it, and where the numbers come from.
 *
 * Wording rules: plain, neutral, no advice, no claim the source does not make.
 * Every step names its source and one thing its number leaves out.
 */
import type { Shot } from "./scene"
import {
  AGE_MULTIPLE,
  COIN_VALUE,
  HOUSEHOLD_COINS,
  HOUSEHOLDS_EACH,
  ROW_COINS,
  LAST_YEAR,
  sharesFor,
  TOP_1_COINS,
  topOneRange,
} from "./storyData"
import { MEAN_HOUSEHOLD_WEALTH, percentileOfWealth, WAS_ROUND_8 } from "@/utils/wealthDistribution"

export interface StorySource {
  name: string
  who: string
  period: string
  url: string
  accessed: string
}

export const SOURCES = {
  ons: {
    name: "ONS, Wealth and Assets Survey",
    who: "households in Great Britain",
    period: "April 2020 to March 2022",
    url: WAS_ROUND_8.bulletinUrl,
    accessed: WAS_ROUND_8.accessed,
  },
  wid: {
    name: "World Inequality Database",
    who: "adults in the UK",
    period: `1900 to ${LAST_YEAR}`,
    url: "https://wid.world/country/united-kingdom/",
    accessed: "2026-12-22",
  },
} as const satisfies Record<string, StorySource>

/** Where the reader stands. */
export interface Reader {
  /** One of the hundred, 0 to 99. */
  household: number
  /** Total net wealth in GBP that put them there. */
  wealth: number
  /** False until they choose; the story then uses the middle household. */
  chosen: boolean
}

export interface StoryLabel {
  household: number
  /** Height in coins. Left out, the label sits above the peg's head. */
  coins?: number
  text: string
  tone?: "you" | "plain"
}

export interface Beat {
  id: string
  /** Screens of scrolling this step lasts. */
  length: number
  title: (r: Reader) => string
  body: (r: Reader) => string
  source: keyof typeof SOURCES
  /** One thing the number does not say. */
  leavesOut: string
  coins: "equal" | "real" | "years"
  byPart?: boolean
  pegs?: boolean
  you?: boolean
  shot: (r: Reader) => Shot
  labels?: (r: Reader) => StoryLabel[]
  /** Households kept in full colour while the rest fade. Left out, all of them. */
  focus?: readonly number[]
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

const { p10, p25, median, p75, p90, p99 } = WAS_ROUND_8
const PUBLISHED_POINTS: readonly number[] = [p10, p25, median, p75, p90, p99]

/**
 * £1.2 million, £503,000, £16,500: as many figures as the source can carry. The points
 * ONS publishes itself are given in full.
 */
export function pounds(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (PUBLISHED_POINTS.includes(abs)) return `${sign}£${abs.toLocaleString("en-GB")}`
  if (abs >= 1e12) return `${sign}£${(abs / 1e12).toFixed(1)} trillion`
  if (abs >= 1e9) return `${sign}£${(abs / 1e9).toFixed(1)} billion`
  if (abs >= 1e6) return `${sign}£${(abs / 1e6).toFixed(1).replace(/\.0$/, "")} million`
  const step = abs >= 100_000 ? 1000 : 100
  return `${sign}£${(Math.round(abs / step) * step).toLocaleString("en-GB")}`
}

const front50 = ROW_COINS.slice(0, 5).reduce((s, n) => s + n, 0)
const back10 = ROW_COINS[9]
const belowMean = Math.round(percentileOfWealth(MEAN_HOUSEHOLD_WEALTH))
const adultsNow = Math.round(sharesFor(LAST_YEAR).top1 * 10)
const adults1984 = Math.round(sharesFor(1984).top1 * 10)
const adults1900 = Math.round(sharesFor(1900).top1 * 10)
const since1984 = topOneRange(1984)

/** How many in every 100 households have less than the reader, never past their own place. */
export function haveLess(r: Reader): number {
  return Math.min(r.household, Math.round(percentileOfWealth(r.wealth)))
}

const coins = (n: number) => (n === 0 ? "no coin" : n === 1 ? "one coin" : `${n} coins`)

const BLOCK: Shot = { at: [4.5, 4.5, 3], fit: [10.4, 7.6], turn: -28, tilt: 34 }

export const BEATS: readonly Beat[] = [
  {
    id: "coins",
    length: 1,
    title: () => "This is all of it.",
    body: () =>
      `Add up what every household in Great Britain owns and take off what they owe: about ${pounds(WAS_ROUND_8.totalWealth)}. Here it is as 1,000 coins. One coin is ${pounds(COIN_VALUE)}.`,
    source: "ons",
    leavesOut:
      "It leaves out Northern Ireland, state pensions, and what a survey cannot reach at the very top.",
    coins: "equal",
    shot: () => BLOCK,
  },
  {
    id: "made-of",
    length: 1,
    title: () => "Wealth is not pay.",
    body: () =>
      "It is what you own, minus what you owe. Three quarters of it is property and private pensions.",
    source: "ons",
    leavesOut:
      "Much of this cannot be spent today: a pension waits for retirement, and a home is lived in.",
    coins: "equal",
    byPart: true,
    shot: () => ({ ...BLOCK, tilt: 50, turn: -18, fit: [9.6, 8.4] }),
  },
  {
    id: "equal",
    length: 1,
    title: () => "Now, a hundred households.",
    body: () =>
      `Each one stands for about ${Math.round(HOUSEHOLDS_EACH / 10_000) * 10_000 === 270_000 ? "270,000" : Math.round(HOUSEHOLDS_EACH).toLocaleString("en-GB")} real ones. If the coins were shared equally, everyone would stand on ten: ${pounds(MEAN_HOUSEHOLD_WEALTH)} each.`,
    source: "ons",
    leavesOut: "This is an average for scale. It is not a forecast or a proposal.",
    coins: "equal",
    byPart: true,
    pegs: true,
    shot: () => ({ ...BLOCK, tilt: 24 }),
  },
  {
    id: "you",
    length: 1.4,
    title: () => "Which one is yours?",
    body: () =>
      "Add up your household's home, pensions, savings and belongings. Take off the mortgage and other debts. A rough guess is fine.",
    source: "ons",
    leavesOut:
      "Places between published points are estimated. The line is from April 2020 to March 2022, so amounts at today's prices may place you a little too high. What you enter stays on this device and is never sent.",
    coins: "equal",
    byPart: true,
    pegs: true,
    you: true,
    shot: (r) => ({
      at: [r.household % 10, Math.floor(r.household / 10), 11],
      fit: [4.6, 3.6],
      turn: -20,
      tilt: 26,
    }),
    labels: (r) => [{ household: r.household, text: r.chosen ? "You" : "The middle", tone: "you" }],
  },
  {
    id: "real",
    length: 1.2,
    title: () => "This is how it is shared.",
    body: () =>
      `Poorest at the front, richest at the back. The ten households in the back row hold ${back10} of the 1,000 coins. The fifty in the front five rows hold ${front50} between them.`,
    source: "ons",
    leavesOut: "It counts what households have, not how they came to have it.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    shot: () => ({ at: [4.5, 5, 40], fit: [10.4, 12.6], turn: -30, tilt: 22 }),
    labels: (r) => [
      { household: r.household, text: r.chosen ? "You" : "The middle", tone: "you" },
      { household: 93, coins: 46, text: `Back row: ${back10} coins` },
    ],
  },
  {
    id: "front",
    length: 1,
    title: () => "The front row shares one coin.",
    body: () =>
      `Each of these ten households has ${pounds(WAS_ROUND_8.p10)} or less. Taken together, most of what they have is belongings, and they owe more than they hold in savings and investments.`,
    source: "ons",
    leavesOut:
      "Some are only starting out: where the head of the household is 16 to 24, median wealth is £15,200. Low wealth is not always low income.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    focus: range(0, 9),
    shot: () => ({ at: [4.5, 1.2, 6], fit: [8.6, 4.4], turn: -12, tilt: 20 }),
    labels: () => [{ household: 4, coins: 11, text: "Ten households, one coin" }],
  },
  {
    id: "middle",
    length: 1,
    title: () => "The middle is not the average.",
    body: () =>
      `The household in the middle has ${pounds(WAS_ROUND_8.median)}: about six coins. The average is ${pounds(MEAN_HOUSEHOLD_WEALTH)}, ten coins, because the back rows pull it up. About ${belowMean} in every 100 households have less than average.`,
    source: "ons",
    leavesOut: `Age matters. Where the head of the household is 65 to 74, median wealth is ${AGE_MULTIPLE} times that at 16 to 24.`,
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    focus: [50, belowMean - 1],
    shot: () => ({ at: [3.2, 5.2, 9], fit: [6.4, 5], turn: -20, tilt: 24 }),
    labels: () => [
      { household: 50, text: `The middle: ${HOUSEHOLD_COINS[50]} coins` },
      { household: belowMean - 1, text: `The average: ${HOUSEHOLD_COINS[belowMean - 1]} coins` },
    ],
  },
  {
    id: "back",
    length: 1,
    title: () => `The back row starts at ${pounds(WAS_ROUND_8.p90)}.`,
    body: () =>
      "For the ten households here, property and private pensions make up about three quarters of what they own.",
    source: "ons",
    leavesOut: "It is what the household owns after debts, not its income in a year.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    focus: range(90, 99),
    shot: () => ({ at: [4.7, 8, 28], fit: [8.8, 7.4], turn: -14, tilt: 13 }),
    labels: () => [{ household: 90, text: `${pounds(WAS_ROUND_8.p90)} to stand here` }],
  },
  {
    id: "one",
    length: 1.2,
    title: () => "Then there is the last one.",
    body: () =>
      `The hundredth household stands on ${TOP_1_COINS} coins, a tenth of everything. That is about as much as the first fifty households have together. The wealthiest 1% begin at ${pounds(WAS_ROUND_8.p99)}.`,
    source: "ons",
    leavesOut:
      "The stack is an average for the top 1%. The spread inside it is wide, and a survey reaches few of the very wealthiest.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    focus: [...range(0, 49), 99],
    shot: () => ({ at: [5.2, 5, 48], fit: [9.4, 12.2], turn: -32, tilt: 15 }),
    labels: () => [
      { household: 99, text: `${TOP_1_COINS} coins` },
      { household: 32, coins: 15, text: `Fifty households: ${front50} coins` },
    ],
  },
  {
    id: "view",
    length: 1.2,
    title: (r) => (r.chosen ? "The view from where you stand." : "The view from the middle."),
    body: (r) => {
      const mine = HOUSEHOLD_COINS[r.household]
      const who = r.chosen ? "You are" : "The middle household is"
      const place = haveLess(r)
      if (place < 1) return `${who} standing on ${coins(mine)}, at the front of the line.`
      if (r.household >= 99) return `${who} on the tallest stack, looking back over the other 99.`
      return `${who} standing on ${coins(mine)}. About ${place} in every 100 households have less, and ${100 - place} have more.`
    },
    source: "ons",
    leavesOut: "A place in the line says nothing about how well someone lives, or what they need.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    shot: (r) => {
      const row = Math.floor(r.household / 10)
      const col = r.household % 10
      // From the back row, look forward over everyone else.
      if (row >= 9) return { at: [col * 0.6 + 2, 6.4, 34], fit: [8.4, 10], turn: 158, tilt: 26 }
      // From anywhere else, stand near the reader's peg and look up at the tallest stack.
      return {
        at: [(col + 9) / 2, row + 2, HOUSEHOLD_COINS[r.household] + 42],
        fit: [4.6, 8.6],
        turn: -22,
        tilt: 3,
      }
    },
    labels: (r) => [{ household: r.household, text: r.chosen ? "You" : "The middle", tone: "you" }],
  },
  {
    id: "missing",
    length: 1.2,
    title: () => "A survey can miss the very top.",
    body: () =>
      `So here is a second count. The World Inequality Database estimates shares from published studies of top wealth and from national financial accounts. It counts adults, not households, and splits what a couple has between the two. In ${LAST_YEAR} its top one in a hundred holds ${adultsNow} of the 1,000 coins.`,
    source: "wid",
    leavesOut:
      "The gap between the two counts is not what the survey missed: this one is people, another year and another method. It gives the shares of the top one and the top ten, so everyone else is drawn level, in one colour.",
    coins: "years",
    pegs: true,
    shot: () => ({ at: [4.5, 6, 106], fit: [11, 22.5], turn: -34, tilt: 10 }),
    labels: () => [{ household: 99, text: `${LAST_YEAR}: ${adultsNow} coins` }],
  },
  {
    id: "years",
    length: 5,
    title: () => "Go back to 1900.",
    body: () =>
      `The same picture, year by year. In 1900 the last one stands on ${adults1900} coins. By 1984 it is ${adults1984}. From then to ${LAST_YEAR} it stays between ${since1984.low} and ${since1984.high}.`,
    source: "wid",
    leavesOut:
      "Each year is a new hundred, not the same people. Shares can fall while everyone gets richer, and rise while everyone gets poorer. The database calls its figures before 1980 approximate, and 1915 to 1918 and 1942 to 1945 have no data.",
    coins: "years",
    pegs: true,
    shot: () => ({ at: [4.5, 5, 345], fit: [16, 69], turn: -34, tilt: 9, aside: 0.62 }),
  },
  {
    id: "end",
    length: 1,
    title: (r) => (r.chosen ? "And this one is you." : "And this one could be you."),
    body: () => "One hundred households, one thousand coins. Now you have seen where they are.",
    source: "ons",
    leavesOut: "Below: what these numbers do not say, the coins in tables, and the sources.",
    coins: "real",
    byPart: true,
    pegs: true,
    you: true,
    shot: () => ({ at: [4.5, 5, 40], fit: [10.4, 12.6], turn: 24, tilt: 26 }),
    labels: (r) => [{ household: r.household, text: r.chosen ? "You" : "The middle", tone: "you" }],
  },
]
