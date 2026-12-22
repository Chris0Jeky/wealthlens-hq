/**
 * Wealth position utilities: where a household in Great Britain sits in the
 * distribution of household total net wealth, using the ONS Wealth and Assets
 * Survey (WAS), April 2020 to March 2022 (Round 8).
 *
 * Every number comes from `wealthDistribution.ts`, the one place that holds the
 * points ONS publishes and interpolates between them. Nothing is hard-coded here,
 * so the calculator, the wealth scale and the hundred-households story agree.
 *
 * Source: ONS, Total wealth in Great Britain: April 2020 to March 2022
 * URL: https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2020tomarch2022
 * Accessed: 2026-12-22
 *
 * All calculation is client-side. No personal data is stored or transmitted.
 */
import {
  MEAN_HOUSEHOLD_WEALTH,
  WAS_ROUND_8,
  percentileOfWealth,
  wealthAtPercentile,
} from "@/utils/wealthDistribution"

/** Percentiles ONS publishes directly. Every other edge or median is interpolated. */
const PUBLISHED_PERCENTILES: readonly number[] = [10, 25, 50, 75, 90, 99]

/**
 * Wealth at a percentile for display: exact where ONS publishes it, otherwise
 * interpolated and rounded to the nearest £1,000 so it does not look measured.
 */
function displayWealthAt(percentile: number): number {
  const value = wealthAtPercentile(percentile)
  return PUBLISHED_PERCENTILES.includes(percentile) ? value : Math.round(value / 1_000) * 1_000
}

/** Wealth, in GBP, at or below which a household is in decile n (n = 1 to 9). */
export const DECILE_BOUNDARIES: readonly number[] = Array.from({ length: 9 }, (_, i) =>
  displayWealthAt((i + 1) * 10),
)

/**
 * Whether a decile edge is a figure ONS publishes. Of the nine edges only the
 * 10th, 50th and 90th percentiles are; the rest are interpolated.
 */
export const DECILE_BOUNDARY_PUBLISHED: readonly boolean[] = DECILE_BOUNDARIES.map((_, i) =>
  PUBLISHED_PERCENTILES.includes((i + 1) * 10),
)

/** One sentence for the UI wherever interpolated edges are shown. */
export const INTERPOLATION_NOTE =
  "Figures marked ~ are not published by ONS: they are interpolated between the points ONS does publish and rounded to the nearest £1,000."

/**
 * Decile metadata with display labels and median values.
 * A decile's median is the 5th, 15th, ... 95th percentile of the same curve.
 */
export interface DecileInfo {
  /** Decile number 1-10 */
  decile: number
  /** Lower boundary (exclusive), null for decile 1 */
  lowerBound: number | null
  /** Upper boundary (inclusive), null for decile 10 */
  upperBound: number | null
  /** Median wealth for this decile (interpolated unless ONS publishes it) */
  median: number
  /** Whether `median` is a figure ONS publishes (only deciles 3 and 8) */
  medianPublished: boolean
  /** Display label for the range; "~" marks an interpolated edge */
  rangeLabel: string
}

function edgeLabel(index: number): string {
  const mark = DECILE_BOUNDARY_PUBLISHED[index] ? "" : "~"
  return `${mark}£${DECILE_BOUNDARIES[index].toLocaleString("en-GB")}`
}

export const DECILE_DATA: readonly DecileInfo[] = Array.from({ length: 10 }, (_, i) => {
  const lowerBound = i === 0 ? null : DECILE_BOUNDARIES[i - 1]
  const upperBound = i === 9 ? null : DECILE_BOUNDARIES[i]
  const medianPercentile = i * 10 + 5
  let rangeLabel: string
  if (i === 0) rangeLabel = `up to ${edgeLabel(0)}`
  else if (i === 9) rangeLabel = `${edgeLabel(8)}+`
  else rangeLabel = `${edgeLabel(i - 1)} – ${edgeLabel(i)}`
  return {
    decile: i + 1,
    lowerBound,
    upperBound,
    median: displayWealthAt(medianPercentile),
    medianPublished: PUBLISHED_PERCENTILES.includes(medianPercentile),
    rangeLabel,
  }
})

/**
 * Share of all household wealth held by the top tenth, and by the bottom half,
 * in this round. Source: the site's decile series (public/data/wealth-by-decile.json,
 * ONS Table 2.2): top decile £5,523.2bn and bottom five deciles
 * £13.9bn + £78.4bn + £195.6bn + £392.5bn + £652.0bn of £13,567.9bn in total.
 */
export const WEALTH_SHARES = {
  top10Percent: Math.round((5_523.2 / 13_567.9) * 100),
  bottom50Percent: Math.round(((13.9 + 78.4 + 195.6 + 392.5 + 652.0) / 13_567.9) * 100),
} as const

/** Key comparison statistics from ONS WAS Round 8. */
export const COMPARISON_STATS = {
  /** Median total household net wealth, households in Great Britain (published) */
  medianGB: WAS_ROUND_8.median,
  /** Mean household net wealth: aggregate wealth divided by households */
  meanGB: Math.round(MEAN_HOUSEHOLD_WEALTH / 100) * 100,
  /** Median of the bottom 50% of households = the 25th percentile (published) */
  medianBottom50: WAS_ROUND_8.p25,
  /** Median of the top 50% of households = the 75th percentile (published) */
  medianTop50: WAS_ROUND_8.p75,
  /** Wealth at the 10th percentile (published) */
  bottom10Threshold: WAS_ROUND_8.p10,
  /** Threshold to enter the top 10% of households by wealth (published) */
  top10Threshold: WAS_ROUND_8.p90,
  /** Threshold to enter the top 1%: the 99th percentile, the finest point ONS publishes */
  top1Threshold: WAS_ROUND_8.p99,
  /** Source citation text */
  source: WAS_ROUND_8.source,
  /** Source URL */
  sourceUrl: WAS_ROUND_8.bulletinUrl,
  /** Access date */
  accessed: WAS_ROUND_8.accessed,
  /** Survey period, for display */
  period: "April 2020 to March 2022",
} as const

/**
 * Plain-language note on the pension change. ONS says on the workbook cover
 * sheet that this round values pensions differently from earlier rounds.
 */
export const PENSION_VALUATION_NOTE =
  "This round of the survey changed how pensions are valued, so its thresholds are not comparable with earlier rounds of the survey."

/**
 * Maximum displayable wealth (£100 billion). Values above this produce
 * unwieldy display and are far beyond meaningful interpolation.
 * The calculator will show a capped message for inputs above this.
 */
export const MAX_DISPLAYABLE_WEALTH = 100_000_000_000

/**
 * Returns the decile (1-10) for a given total net household wealth.
 * Decile 1 is the least wealthy 10%, decile 10 is the wealthiest 10%.
 * A household exactly on an edge belongs to the lower decile.
 *
 * @param wealth - Total net household wealth in GBP
 * @returns Decile number from 1 to 10
 */
export function getDecile(wealth: number): number {
  for (let i = 0; i < DECILE_BOUNDARIES.length; i++) {
    if (wealth <= DECILE_BOUNDARIES[i]) {
      return i + 1
    }
  }
  return 10
}

/**
 * Returns the percentile (0-99) for a given total net household wealth: the
 * share of households with less wealth, from the published ONS points with
 * straight-line interpolation between them (see wealthDistribution.ts).
 *
 * ONS publishes nothing finer than the 99th percentile, so anything at or
 * above £3,121,500 returns 99 and means "at least 99".
 *
 * @param wealth - Total net household wealth in GBP
 * @returns Percentile from 0 to 99
 */
export function getPercentile(wealth: number): number {
  return Math.min(99, Math.max(0, Math.round(percentileOfWealth(wealth))))
}

/**
 * Returns a contextual message describing the user's position among
 * households in Great Britain.
 *
 * @param decile - Decile number from 1 to 10
 * @returns A plain-English contextual message
 */
export function getContext(decile: number): string {
  const median = formatGBP(COMPARISON_STATS.medianGB)
  switch (decile) {
    case 1:
      return `You are in the bottom 10% of households in Great Britain by total net wealth, which means ${formatGBP(DECILE_BOUNDARIES[0])} or less. Some households here owe more than they own.`
    case 5:
      return `You are around the middle of household wealth in Great Britain. The median household has ${median} in total net wealth.`
    case 10:
      return `You are in the wealthiest 10% of households in Great Britain. In this round the top 10% held about ${WEALTH_SHARES.top10Percent}% of all household wealth, and the bottom half together held about ${WEALTH_SHARES.bottom50Percent}%. The top 1% start at ${formatGBP(COMPARISON_STATS.top1Threshold)}; ONS publishes nothing finer.`
    default: {
      const position = decile < 5 ? "below" : "above"
      return `You have more wealth than roughly ${decile - 1} in 10 households in Great Britain. You are ${position} the median of ${median}.`
    }
  }
}

/**
 * Formats a number as a GBP currency string.
 * Uses compact notation for large numbers.
 *
 * @param value - Amount in GBP
 * @returns Formatted string like "£1,234" or "-£500"
 */
export function formatGBP(value: number): string {
  const isNeg = value < 0
  const abs = Math.abs(value)
  const formatted = abs.toLocaleString("en-GB", {
    maximumFractionDigits: 0,
  })
  return `${isNeg ? "-" : ""}£${formatted}`
}
