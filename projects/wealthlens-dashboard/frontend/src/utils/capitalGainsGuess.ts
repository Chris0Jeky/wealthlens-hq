/**
 * Figures and words for "Who makes the capital gains?" (/tools/capital-gains-guess).
 *
 * All from HMRC's Capital Gains Tax statistics, Table 2, for individuals (not trusts) with
 * capital gains tax to pay. The people and gains of 2024-25 are read from
 * public/data/cgt-concentration.json, copied from Table 2.1a. The tax of 2024-25 and the three
 * earlier years are not in that file, so they are typed here from Tables 2.1a, 2.2a, 2.3 and 2.4.
 * The only sums done here are totals, shares and rounding.
 *
 * HMRC gives people in thousands and money in £ million. Published 27 August 2026, accessed
 * 2026-12-23.
 */
import data from "../../public/data/cgt-concentration.json"

export const YEAR = "2024-25"

/** How many people stand for everyone who paid, and how many pounds for all their gains. */
export const PEOPLE = 200
export const POUNDS = 100

const TOP_FROM = 5_000_000
const SMALL_BELOW = 25_000

const total = (rows: typeof data.data, field: "num_taxpayers_thousands" | "total_gains_millions") =>
  rows.reduce((sum, row) => sum + row[field], 0)

export const ALL_PEOPLE = total(data.data, "num_taxpayers_thousands")
/** HMRC's own total for the 13 bands: rounding makes theirs £119,258 million, as here. */
export const ALL_GAINS = total(data.data, "total_gains_millions")

export interface GainGroup {
  key: "top" | "middle" | "small"
  /** Size of each person's gains, as printed under the pile. */
  size: string
  /** Of 200 people who paid the tax, and of every £100 of their gains. */
  people: number
  pounds: number
}

const group = (key: GainGroup["key"], size: string, has: (lower: number) => boolean): GainGroup => {
  const rows = data.data.filter((row) => has(row.band_lower))
  return {
    key,
    size,
    people: Math.round((total(rows, "num_taxpayers_thousands") / ALL_PEOPLE) * PEOPLE),
    pounds: Math.round((total(rows, "total_gains_millions") / ALL_GAINS) * POUNDS),
  }
}

export const GROUPS: readonly GainGroup[] = [
  group("top", "£5m or more", (lower) => lower >= TOP_FROM),
  group("middle", "£25,000 to £5m", (lower) => lower >= SMALL_BELOW && lower < TOP_FROM),
  group("small", "under £25,000", (lower) => lower < SMALL_BELOW),
]

const topRow = data.data.find((row) => row.band_lower === TOP_FROM)!
/** Thousands of people, and £ million. */
export const TOP_PEOPLE = topRow.num_taxpayers_thousands
export const TOP_GAINS = topRow.total_gains_millions

export const ANSWER = GROUPS[0].pounds

/** £ million of capital gains tax, individuals, Table 2.1a. */
const TOP_TAX = 9_939
const ALL_TAX = 22_503
export const TAX_POUNDS = Math.round((TOP_TAX / ALL_TAX) * 100)

/** Trusts, Table 2.1b: how many (thousands) and £ million, of all sizes and of £5 million or more. */
const TRUST_TOP_GAINS = 4_266
export const TRUSTS = { count: 32, gains: 8_057 } as const
/** The answer with trusts counted in. */
export const WITH_TRUSTS = Math.round(
  ((TOP_GAINS + TRUST_TOP_GAINS) / (ALL_GAINS + TRUSTS.gains)) * POUNDS,
)

export interface GainYear {
  year: string
  /** £ million of gains: people with gains of £5 million or more, and everyone who paid. */
  top: number
  all: number
}

export const YEARLY: readonly GainYear[] = [
  { year: "2021-22", top: 35_856, all: 88_828 },
  { year: "2022-23", top: 29_061, all: 77_978 },
  { year: "2023-24", top: 23_645, all: 66_636 },
  { year: YEAR, top: TOP_GAINS, all: ALL_GAINS },
]

export const topShare = ({ top, all }: GainYear) => (top / all) * 100
/** "40.6": one decimal place. */
export const percent = (value: number) => value.toFixed(1)
/** "£119.3 billion" from £ million. */
export const billions = (millions: number) => `£${(millions / 1000).toFixed(1)} billion`

const shares = YEARLY.map(topShare)
export const LOWEST_SHARE = Math.min(...shares)
export const HIGHEST_SHARE = Math.max(...shares)

export function scoreLine(guess: number | null): string {
  if (guess === null) return "You did not guess."
  const gap = guess - ANSWER
  if (gap === 0) return `You guessed £${guess}. That is right to the nearest pound.`
  return `You guessed £${guess}, which is £${Math.abs(gap)} too ${gap > 0 ? "high" : "low"}.`
}

export interface Source {
  name: string
  url: string
}

export const ACCESSED = "2026-12-23"

export const TABLE_SOURCE: Source = {
  name: "HMRC, Capital Gains Tax statistics, Table 2: size of gain (published 27 August 2026)",
  url: "https://www.gov.uk/government/statistics/capital-gains-tax-statistics",
}

export const COMMENTARY_SOURCE: Source = {
  name: "HMRC, Capital Gains Tax commentary (updated 27 August 2026)",
  url: "https://www.gov.uk/government/statistics/capital-gains-tax-statistics/capital-gains-tax-commentary--2",
}

export const RULES_SOURCE: Source = {
  name: "GOV.UK, Capital Gains Tax: what you pay it on, rates and allowances",
  url: "https://www.gov.uk/capital-gains-tax/what-you-pay-it-on",
}

export const HOME_SOURCE: Source = {
  name: "GOV.UK, Tax when you sell your home",
  url: "https://www.gov.uk/tax-sell-home",
}

/** The landing page's "Next release" month. */
export const NEXT_RELEASE = "August 2027"

/** The text the copy button puts on the clipboard. */
export const copyText = (page: string) =>
  `In ${YEAR}, people with capital gains of £5 million or more were about 1 in ${PEOPLE} of those who ` +
  `paid UK capital gains tax. They made ${percent(topShare(YEARLY.at(-1)!))}% of the gains and paid ` +
  `${percent((TOP_TAX / ALL_TAX) * 100)}% of the tax. Individuals, not trusts; provisional. ` +
  `${TABLE_SOURCE.name}, sheet 2.1a, ${TABLE_SOURCE.url}, accessed ${ACCESSED}. ${page}`
