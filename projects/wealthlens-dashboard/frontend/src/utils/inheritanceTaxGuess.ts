/**
 * Figures and words for "Who pays inheritance tax?" (/tools/inheritance-tax-guess).
 *
 * Two kinds of figure, kept apart:
 *
 * - Yearly shares of UK deaths come from public/data/inheritance-tax.json, copied from HMRC
 *   Table 12.1. They are read here and never retyped. The three shares for the latest year are
 *   rounded to whole numbers of 100 deaths (see `ENVELOPES`).
 * - The share of an estate that goes in tax, by size of estate, is not in any HMRC table. HMRC
 *   states it in words under Figure 3 of its commentary, so those numbers are typed from that
 *   text, with the sentence they come from in `AETR_BANDS`. Nothing else is worked out or filled in.
 *
 * HMRC rounds to three significant figures. UK figures. Accessed 2026-12-23.
 */
import data from "../../public/data/inheritance-tax.json"

export interface YearShare {
  /** Tax year of death, such as "2023-24". */
  year: string
  /** Percent of all UK deaths whose estate paid inheritance tax. */
  taxedPct: number
}

export const LATEST = data.summary
export const LATEST_YEAR = LATEST.year

/** Whole numbers of 100 deaths for the three envelope groups. */
export const ENVELOPES = {
  paid: Math.round(LATEST.taxed_pct),
  sent: Math.round(LATEST.not_taxed_pct),
  plain: Math.round(LATEST.not_reporting_pct),
} as const

export const YEARLY: readonly YearShare[] = data.by_year.map((row) => ({
  year: row.year,
  taxedPct: row.taxed_pct,
}))

export const HIGHEST = YEARLY.reduce((top, row) => (row.taxedPct > top.taxedPct ? row : top))
export const LOWEST = YEARLY.reduce((low, row) => (row.taxedPct < low.taxedPct ? row : low))

/** "4.72" or "3.9": up to two decimals, no trailing zero. */
export const percent = (value: number) => String(Number(value.toFixed(2)))

export function scoreLine(guess: number | null): string {
  if (guess === null) return "You did not guess."
  const gap = guess - ENVELOPES.paid
  if (gap === 0) return `You guessed ${guess}. That is right to the nearest whole number.`
  return `You guessed ${guess}, which is ${Math.abs(gap)} too ${gap > 0 ? "many" : "few"}.`
}

/** Percent of all the tax due in 2023-24 that came from widowed people's estates (section 7.3). */
export const WIDOWED_SHARE = 59

/** The tax rate everyone knows, and HMRC's average rate for the estates that paid. */
export const HEADLINE_RATE = 40
export const AVERAGE_RATE = 13

export interface RateBand {
  /** Net estate between these values, as HMRC words it. */
  estate: string
  /** Average share of the estate paid in tax, whole percent. */
  rate: number
}

/** HMRC's order, smallest estates first. HMRC gives no figure in words for £400,000 to £1 million. */
export const AETR_BANDS: readonly RateBand[] = [
  { estate: "£300,000 to £400,000", rate: 4 },
  { estate: "£1 million to £1.5 million", rate: 12 },
  { estate: "£1.5 million to £2 million", rate: 19 },
  { estate: "£2 million to £7.5 million", rate: 25 },
  { estate: "£7.5 million to £10 million", rate: 23 },
  { estate: "Above £10 million", rate: 18 },
]

export interface Source {
  name: string
  url: string
  accessed: string
}

const ACCESSED = "2026-12-23"

export const SHARE_SOURCE: Source = {
  name: "HMRC, Inheritance Tax liabilities statistics, Table 12.1 (released July 2026)",
  url: "https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics",
  accessed: ACCESSED,
}

export const RATE_SOURCE: Source = {
  name: "HMRC, Inheritance Tax liabilities statistics: commentary, Figure 3 and the text under it",
  url: "https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics/inheritance-tax-liabilities-statistics-commentary",
  accessed: ACCESSED,
}

export const COUPLES_SOURCE: Source = {
  name: "GOV.UK, How Inheritance Tax works",
  url: "https://www.gov.uk/inheritance-tax",
  accessed: ACCESSED,
}

export const RELIEF_SOURCE: Source = {
  name: "GOV.UK, Agricultural Relief for Inheritance Tax",
  url: "https://www.gov.uk/guidance/agricultural-relief-on-inheritance-tax",
  accessed: ACCESSED,
}

export const PENSION_SOURCE: Source = {
  name: "GOV.UK, Inheritance Tax: unused pension funds and death benefits (published 26 November 2025)",
  url: "https://www.gov.uk/government/publications/inheritance-tax-unused-pension-funds-and-death-benefits/inheritance-tax-unused-pension-funds-and-death-benefits",
  accessed: ACCESSED,
}

/** HMRC's commentary says the next release is scheduled for this month. */
export const NEXT_RELEASE = "July 2027"

/** What the year-by-year bars say to a screen reader. */
export const yearlyLabel = () =>
  `Share of UK deaths that led to an inheritance tax charge, ${YEARLY[0].year} to ${LATEST_YEAR}. ` +
  `Highest ${percent(HIGHEST.taxedPct)}% in ${HIGHEST.year}, lowest ${percent(LOWEST.taxedPct)}% in ` +
  `${LOWEST.year}, ${percent(LATEST.taxed_pct)}% in ${LATEST_YEAR}, the highest since ${HIGHEST.year}.`

/** The text the copy button puts on the clipboard. */
export const copyText = (pageUrl: string) =>
  `Of 100 deaths in the UK in ${LATEST_YEAR}, ${ENVELOPES.paid} led to an inheritance tax charge ` +
  `(HMRC: ${percent(LATEST.taxed_pct)}%). For the estates that paid, the average share of the ` +
  `estate paid in tax was ${AVERAGE_RATE}%, against a headline rate of ${HEADLINE_RATE}%. ` +
  `Sources: ${SHARE_SOURCE.name}, ${SHARE_SOURCE.url}; ${RATE_SOURCE.name}, ${RATE_SOURCE.url}; ` +
  `both accessed ${ACCESSED}. ${pageUrl}`
