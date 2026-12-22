/**
 * The published distribution of household total net wealth in Great Britain,
 * April 2020 to March 2022 (Wealth and Assets Survey, Round 8).
 *
 * This is the single home for "how much wealth puts a household at which point
 * of the line". The calculator, the wealth scale and the hundred-households
 * story all read it, so they cannot disagree.
 *
 * Two ONS publications of the same release feed it:
 *
 * 1. Bulletin: P10 (£16,500), median (£293,700), P90 (£1,200,500), P99 (£3,121,500).
 * 2. Workbook, Table 2.4: P25 (£70,500) and P75 (£662,100).
 *    Workbook, Table 2.5: weighted household counts in seven wealth bands, with
 *    the quartiles inside each band. A band's cumulative household count says
 *    which percentile its edge sits at, and its quartiles add three more points
 *    inside the band.
 *
 * ONS does not publish every percentile for this round, so values between two
 * published points are straight-line interpolation. No gap below the 90th
 * percentile is wider than five percentiles.
 *
 * Bulletin: https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2020tomarch2022
 * Workbook: https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain
 * Accessed: 2026-12-22. Licence: Open Government Licence v3.0.
 */

/** Citation shared by every surface that shows a figure from this file. */
export const WAS_ROUND_8 = {
  source: "ONS Wealth and Assets Survey, April 2020 to March 2022",
  bulletinUrl:
    "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2020tomarch2022",
  datasetUrl:
    "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
  accessed: "2026-12-22",
  /** Weighted households in the survey, Table 2.2. */
  households: 26_991_000,
  /** Aggregate household total wealth in GBP, sum of the ten deciles in Table 2.2. */
  totalWealth: 13_567_890_000_000,
  /** Published points, in GBP. */
  p10: 16_500,
  p25: 70_500,
  median: 293_700,
  p75: 662_100,
  p90: 1_200_500,
  p99: 3_121_500,
} as const

/** Mean wealth per household: aggregate wealth divided by households. */
export const MEAN_HOUSEHOLD_WEALTH = WAS_ROUND_8.totalWealth / WAS_ROUND_8.households

interface Band {
  /** Upper edge of the band in GBP; null for the open top band. */
  upper: number | null
  /** Weighted households in the band, thousands. */
  households: number
  /** 25th, 50th and 75th percentile of wealth inside the band, GBP. */
  quartiles: readonly [number, number, number]
}

/** ONS Table 2.5, April 2020 to March 2022 column, as published. */
export const WEALTH_BANDS: readonly Band[] = [
  { upper: 20_000, households: 3132, quartiles: [3_500, 8_300, 14_800] },
  { upper: 85_000, households: 4237, quartiles: [29_300, 42_900, 63_700] },
  { upper: 200_000, households: 3650, quartiles: [109_200, 135_900, 165_500] },
  { upper: 300_000, households: 2655, quartiles: [224_400, 247_800, 274_000] },
  { upper: 500_000, households: 4084, quartiles: [344_200, 396_200, 447_000] },
  { upper: 1_000_000, households: 5416, quartiles: [579_700, 681_100, 823_200] },
  { upper: null, households: 3816, quartiles: [1_161_200, 1_437_600, 1_938_500] },
]

export interface QuantilePoint {
  /** Share of households at or below `wealth`, 0 to 100. */
  percentile: number
  /** Household total net wealth, GBP. */
  wealth: number
}

function buildPoints(): QuantilePoint[] {
  const all = WEALTH_BANDS.reduce((sum, band) => sum + band.households, 0)
  const points: QuantilePoint[] = [
    { percentile: 10, wealth: WAS_ROUND_8.p10 },
    { percentile: 25, wealth: WAS_ROUND_8.p25 },
    { percentile: 50, wealth: WAS_ROUND_8.median },
    { percentile: 75, wealth: WAS_ROUND_8.p75 },
    { percentile: 90, wealth: WAS_ROUND_8.p90 },
    { percentile: 99, wealth: WAS_ROUND_8.p99 },
  ]
  let below = 0
  for (const band of WEALTH_BANDS) {
    band.quartiles.forEach((wealth, i) => {
      points.push({
        percentile: (100 * (below + (band.households * (i + 1)) / 4)) / all,
        wealth,
      })
    })
    below += band.households
    if (band.upper !== null) {
      points.push({ percentile: (100 * below) / all, wealth: band.upper })
    }
  }
  return points.sort((a, b) => a.percentile - b.percentile)
}

/** Every published point of the distribution, lowest first. */
export const QUANTILE_POINTS: readonly QuantilePoint[] = buildPoints()

const FIRST = QUANTILE_POINTS[0]
const LAST = QUANTILE_POINTS[QUANTILE_POINTS.length - 1]

/**
 * Wealth at a percentile, interpolated between published points.
 *
 * Below the first point (about the 3rd percentile) the line runs to £0, although
 * some households there owe more than they own. Above the 99th percentile ONS
 * publishes nothing, so the 99th-percentile value is returned: treat it as "at least".
 */
export function wealthAtPercentile(percentile: number): number {
  if (Number.isNaN(percentile)) return Number.NaN
  if (percentile <= 0) return 0
  if (percentile <= FIRST.percentile) return (FIRST.wealth * percentile) / FIRST.percentile
  if (percentile >= LAST.percentile) return LAST.wealth
  const i = QUANTILE_POINTS.findIndex((p) => p.percentile >= percentile)
  const a = QUANTILE_POINTS[i - 1]
  const b = QUANTILE_POINTS[i]
  const t = (percentile - a.percentile) / (b.percentile - a.percentile)
  return a.wealth + t * (b.wealth - a.wealth)
}

/**
 * Share of households (0 to 100) with less than `wealth`, interpolated between
 * published points. Zero or negative wealth returns 0 (below the lowest published
 * point, about £3,500 at the 2.9th percentile, the line to £0 is not measured), and
 * NaN returns NaN rather than a rank. Anything at or above the
 * published 99th percentile returns 99: ONS publishes nothing finer.
 */
export function percentileOfWealth(wealth: number): number {
  if (Number.isNaN(wealth)) return Number.NaN
  if (!(wealth > 0)) return 0
  if (wealth <= FIRST.wealth) return (FIRST.percentile * wealth) / FIRST.wealth
  if (wealth >= LAST.wealth) return LAST.percentile
  const i = QUANTILE_POINTS.findIndex((p) => p.wealth >= wealth)
  const a = QUANTILE_POINTS[i - 1]
  const b = QUANTILE_POINTS[i]
  const t = (wealth - a.wealth) / (b.wealth - a.wealth)
  return a.percentile + t * (b.percentile - a.percentile)
}
