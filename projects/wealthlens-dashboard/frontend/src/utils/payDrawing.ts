/**
 * Figures and words for "Where did pay go after 2008?" (/tools/pay-since-2008).
 *
 * `REAL_PAY` is ONS series A3WX, year by year: average total weekly pay in Great Britain with
 * rising prices taken out, in 2015 prices. ONS uses the CPIH price index. `PAYSLIP` is the
 * same pay in the money of the day (series KAB9). ONS rounds both to whole pounds. `CPIH` and
 * `CPI` are its two price indices, 2015 = 100 (series L522 and D7BT). All are copied from ONS.
 * The only sums done here are differences, percentages and `PACE_2025`.
 *
 * Pay series released 15 December 2026. All accessed 2026-12-23.
 */
export const REAL_PAY: Readonly<Record<number, number>> = {
  2000: 427,
  2001: 442,
  2002: 449,
  2003: 457,
  2004: 471,
  2005: 482,
  2006: 493,
  2007: 505,
  2008: 505,
  2009: 495,
  2010: 494,
  2011: 487,
  2012: 481,
  2013: 475,
  2014: 473,
  2015: 483,
  2016: 490,
  2017: 489,
  2018: 492,
  2019: 500,
  2020: 504,
  2021: 520,
  2022: 512,
  2023: 514,
  2024: 524,
  2025: 528,
}

export const PAYSLIP = { 2008: 434, 2025: 728 } as const
const CPIH = { 2008: 86.2, 2025: 138.0 } as const
const CPI = { 2008: 84.7, 2025: 138.4 } as const

export const FIRST = 2000
export const TURN = 2008
export const LAST = 2025
export const YEARS: readonly number[] = Object.keys(REAL_PAY).map(Number)

export const ANSWER = REAL_PAY[LAST]
export const GAIN_BEFORE = REAL_PAY[TURN] - REAL_PAY[FIRST]
export const GAIN_AFTER = ANSWER - REAL_PAY[TURN]

const later = YEARS.filter((year) => year > TURN)
/** The year pay was lowest after 2008, and the first year it was above 2008 again. */
export const LOWEST_YEAR = later.reduce((low, year) =>
  REAL_PAY[year] < REAL_PAY[low] ? year : low,
)
export const PASSED_YEAR = later.find((year) => REAL_PAY[year] > REAL_PAY[TURN])!

/** Where 2025 would be with the same number of pounds added each year as from 2000 to 2008. */
export const PACE_2025 = Math.round(REAL_PAY[TURN] + (GAIN_BEFORE / (TURN - FIRST)) * (LAST - TURN))

const rise = (from: number, to: number) => Math.round((to / from - 1) * 100)
export const PAYSLIP_RISE = rise(PAYSLIP[TURN], PAYSLIP[LAST])
export const REAL_RISE = rise(REAL_PAY[TURN], ANSWER)
export const PRICE_RISE = rise(CPIH[TURN], CPIH[LAST])
/** The same gain with the CPI index taken out of the payslip figures instead of CPIH. */
export const REAL_RISE_CPI = rise(PAYSLIP[TURN] / CPI[TURN], PAYSLIP[LAST] / CPI[LAST])

/** Guesses this close, in pounds a week, count as spot on. */
const CLOSE = 5

export function scoreLine(guess: number | null): string {
  if (guess === null) return "You did not draw a line."
  const gap = guess - ANSWER
  if (gap === 0) return `You drew £${guess}. That is exactly right.`
  if (Math.abs(gap) <= CLOSE) return `You drew £${guess}. That is within £${CLOSE}.`
  return `You drew £${guess}, which is £${Math.abs(gap)} a week too ${gap > 0 ? "high" : "low"}.`
}

export interface Source {
  name: string
  url: string
}

export const ACCESSED = "2026-12-23"
const ONS_SERIES =
  "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/timeseries"

export const REAL_SOURCE: Source = {
  name: "ONS, Average weekly earnings, whole economy, real terms, total pay (series A3WX)",
  url: `${ONS_SERIES}/a3wx/lms`,
}

export const PAYSLIP_SOURCE: Source = {
  name: "ONS, Average weekly earnings, whole economy, total pay (series KAB9)",
  url: `${ONS_SERIES}/kab9/lms`,
}

const ONS_PRICES = "https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries"

export const CPIH_SOURCE: Source = {
  name: "ONS, CPIH index, all items (series L522)",
  url: `${ONS_PRICES}/l522/mm23`,
}

export const CPI_SOURCE: Source = {
  name: "ONS, CPI index, all items (series D7BT)",
  url: `${ONS_PRICES}/d7bt/mm23`,
}

export const copyText = (page: string) =>
  `Average weekly pay in Great Britain, after rising prices, rose by £${GAIN_BEFORE} from ${FIRST} to ${TURN} ` +
  `(£${REAL_PAY[FIRST]} to £${REAL_PAY[TURN]}) and by £${GAIN_AFTER} from ${TURN} to ${LAST} (to £${ANSWER}). ` +
  `2015 prices. ${REAL_SOURCE.name}, released 15 December 2026, ${REAL_SOURCE.url}, accessed ${ACCESSED}. ${page}`
