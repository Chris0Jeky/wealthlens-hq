/**
 * Wealth Tax Revenue Simulator — estimates annual revenue from a
 * progressive wealth tax on adults. It interpolates
 * between published thresholds and uses a Pareto tail above £10m.
 *
 * This is a simplified model for illustration. It scales Table 1 of the
 * paper below, which already allows for a low level of avoidance.
 *
 * Sources:
 * - Advani, Hughson and Tarrant (2021), Revenue and distributional
 *   modelling for a UK wealth tax, Table 1. Its wealth data is the ONS Wealth
 *   and Assets Survey for 2016 to 2018 with the Sunday Times Rich List 2020.
 *   URL: https://doi.org/10.1111/1475-5890.12280
 *   Accessed: 2026-12-22
 * - Wealth Tax Commission (2020), A wealth tax for the UK
 *   URL: https://www.ukwealth.tax/
 *   Accessed: 2026-05-17
 */

// ============================================================
// TYPES
// ============================================================

/** A single band of a progressive wealth tax */
export interface WealthTaxBand {
  /** Threshold above which this rate applies (GBP) */
  threshold: number
  /** Tax rate as a decimal, e.g. 0.01 = 1% */
  rate: number
}

/** Results from a wealth tax simulation */
export interface SimulationResult {
  /** Estimated annual revenue in GBP */
  annualRevenue: number
  /** Number of taxpayers affected (wealth above lowest threshold) */
  affectedTaxpayers: number
  /** Average tax per affected taxpayer in GBP */
  averageTaxPerTaxpayer: number
  /** Revenue as a percentage of UK GDP */
  revenueAsPercentGDP: number
}

// ============================================================
// CONSTANTS
// ============================================================

/**
 * Total personal wealth in the paper's data (section 2.1): £14.8 trillion, after its two
 * corrections for the richest. Used only below £250,000, which the sliders cannot reach.
 */
export const TOTAL_UK_WEALTH = 14_800_000_000_000

/**
 * UK GDP for calendar year 2023 at current market prices (GBP).
 * Source: Office for National Statistics, YBHA, Quarterly National Accounts (QNA), seasonally adjusted.
 * Observation: £2,766,446 million = £2,766,446,000,000.
 * URL: https://www.ons.gov.uk/economy/grossdomesticproductgdp/timeseries/ybha/qna
 * Release/vintage: 2026-09-30 (supersedes the 2026-08-13 PN2 first estimate of £2,752,164m)
 * Accessed: 2026-10-22
 */
export const UK_GDP = 2_766_446_000_000
export const UK_GDP_YEAR = 2023

/**
 * Total UK households (approximate).
 * Source: ONS Families and Households
 */
export const TOTAL_HOUSEHOLDS = 28_100_000 // 28.1 million

/**
 * Pareto alpha parameter for UK wealth distribution.
 * Estimated from ONS WAS data — lower alpha means heavier tail.
 * A value of ~1.5 is consistent with empirical UK wealth data.
 */
export const PARETO_ALPHA = 1.5

/**
 * Minimum wealth level for Pareto model (scale parameter).
 * We use £250,000 as a reasonable lower bound for the Pareto
 * tail fitting, based on the approximate median being around this level.
 */
export const PARETO_XMIN = 250_000

/**
 * Wealth distribution reference points used for estimating affected
 * taxable units and wealth above each threshold.
 *
 * Advani, Hughson and Tarrant (2021), Table 1, gives the number of adults above each
 * threshold and the flat annual rate that raises GBP10bn, after a low level of avoidance
 * and before administration costs. The taxable base is GBP10bn / rate; `wealthAbove` adds
 * back the exempt slice (threshold x taxpayers).
 *
 * Source URL: https://doi.org/10.1111/1475-5890.12280
 * Accessed: 2026-12-22
 */
const TABLE_1: ReadonlyArray<{ threshold: number; taxpayers: number; rateFor10bn: number }> = [
  { threshold: 250_000, taxpayers: 15_537_000, rateFor10bn: 0.0012 },
  { threshold: 500_000, taxpayers: 8_240_000, rateFor10bn: 0.0017 },
  { threshold: 1_000_000, taxpayers: 3_035_000, rateFor10bn: 0.0031 },
  { threshold: 2_000_000, taxpayers: 631_000, rateFor10bn: 0.0057 },
  { threshold: 5_000_000, taxpayers: 83_000, rateFor10bn: 0.009 },
  { threshold: 10_000_000, taxpayers: 22_000, rateFor10bn: 0.0112 },
]

/**
 * What each low-avoidance estimate in Table 1 raises, before administration costs. The paper
 * lowers taxable wealth by about 7% for each 1% of average tax; the anchors carry that adjustment at the Table 1 rate only, and this model
 * scales in a straight line. Revenue above this amount is therefore an extrapolation.
 */
export const SOURCE_REVENUE = 10_000_000_000

export const WEALTH_THRESHOLDS: ReadonlyArray<{
  threshold: number
  taxpayersAbove: number
  wealthAbove: number
}> = TABLE_1.map(({ threshold, taxpayers, rateFor10bn }) => ({
  threshold,
  taxpayersAbove: taxpayers,
  wealthAbove: Math.round(SOURCE_REVENUE / rateFor10bn + threshold * taxpayers),
}))

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Estimates the number of taxpayers (individuals) with wealth above a given
 * threshold using Pareto interpolation between known data points. The anchors
 * (WEALTH_THRESHOLDS) are per-taxpayer figures from the Wealth Tax Commission.
 *
 * Uses the complementary CDF of a Pareto distribution:
 * P(X > x) = (xmin / x)^alpha for x >= xmin
 *
 * We interpolate between known empirical data points for better accuracy.
 */
export function estimateTaxpayersAbove(threshold: number): number {
  if (threshold <= 0) return TOTAL_HOUSEHOLDS
  if (threshold < PARETO_XMIN) {
    // Sub-£250k fallback only: interpolate from the total-household count down to
    // the first per-taxpayer anchor. This mixes a household base with taxpayer
    // anchors (an approximation), but the simulator slider starts at £500k, so
    // this branch is not reachable from the UI.
    const firstPoint = WEALTH_THRESHOLDS[0]
    const fraction = threshold / PARETO_XMIN
    return Math.round(TOTAL_HOUSEHOLDS + fraction * (firstPoint.taxpayersAbove - TOTAL_HOUSEHOLDS))
  }

  // Find bracketing known thresholds
  const points = WEALTH_THRESHOLDS
  const exactPoint = points.find((point) => point.threshold === threshold)
  if (exactPoint) return exactPoint.taxpayersAbove

  for (let i = 0; i < points.length - 1; i++) {
    if (threshold >= points[i].threshold && threshold <= points[i + 1].threshold) {
      // Log-linear interpolation between known points
      const logRatio =
        Math.log(threshold / points[i].threshold) /
        Math.log(points[i + 1].threshold / points[i].threshold)
      const logTaxpayers =
        Math.log(points[i].taxpayersAbove) +
        logRatio * (Math.log(points[i + 1].taxpayersAbove) - Math.log(points[i].taxpayersAbove))
      return Math.round(Math.exp(logTaxpayers))
    }
  }

  // Above highest known point: extrapolate with Pareto
  const lastPoint = points[points.length - 1]
  const ratio = lastPoint.threshold / threshold
  return Math.max(1, Math.round(lastPoint.taxpayersAbove * Math.pow(ratio, PARETO_ALPHA)))
}

/**
 * Estimates total wealth held above a given threshold using
 * Pareto model interpolation between known data points.
 *
 * For a Pareto distribution with alpha > 1:
 * E[X - threshold | X > threshold] = threshold / (alpha - 1)
 * Total excess wealth = taxpayers_above * threshold / (alpha - 1)
 *
 * We use empirical data points for interpolation where available.
 */
export function estimateWealthAbove(threshold: number): number {
  if (threshold <= 0) return TOTAL_UK_WEALTH
  if (threshold < PARETO_XMIN) {
    // Linear interpolation from all wealth to the first empirical anchor.
    const firstPoint = WEALTH_THRESHOLDS[0]
    const fraction = threshold / PARETO_XMIN
    return TOTAL_UK_WEALTH + fraction * (firstPoint.wealthAbove - TOTAL_UK_WEALTH)
  }

  // Find bracketing known thresholds
  const points = WEALTH_THRESHOLDS
  const exactPoint = points.find((point) => point.threshold === threshold)
  if (exactPoint) return exactPoint.wealthAbove

  for (let i = 0; i < points.length - 1; i++) {
    if (threshold >= points[i].threshold && threshold <= points[i + 1].threshold) {
      // Log-linear interpolation between known points
      const logRatio =
        Math.log(threshold / points[i].threshold) /
        Math.log(points[i + 1].threshold / points[i].threshold)
      const logWealth =
        Math.log(points[i].wealthAbove) +
        logRatio * (Math.log(points[i + 1].wealthAbove) - Math.log(points[i].wealthAbove))
      return Math.exp(logWealth)
    }
  }

  // Above highest known point: Pareto extrapolation
  const lastPoint = points[points.length - 1]
  const ratio = lastPoint.threshold / threshold
  return lastPoint.wealthAbove * Math.pow(ratio, PARETO_ALPHA - 1)
}

/**
 * Estimates the "excess" wealth above a threshold — i.e., the taxable
 * amount for wealth above that threshold. This is the total wealth held
 * by those above the threshold minus the threshold times the number
 * of taxpayers.
 */
export function estimateExcessWealth(threshold: number): number {
  const totalAbove = estimateWealthAbove(threshold)
  const taxpayers = estimateTaxpayersAbove(threshold)
  const exemptPortion = threshold * taxpayers
  return Math.max(0, totalAbove - exemptPortion)
}

// ============================================================
// MAIN SIMULATION
// ============================================================

/**
 * Simulates revenue from a progressive wealth tax with one or more bands.
 *
 * For each band, calculates the revenue from that marginal rate on
 * wealth between that band's threshold and the next band's threshold.
 * Bands should be provided in ascending order of threshold.
 *
 * @param bands - Array of wealth tax bands (threshold + rate), sorted by threshold ascending
 * @returns Simulation results including revenue, affected taxpayers, and comparisons
 */
export function simulateWealthTax(bands: WealthTaxBand[]): SimulationResult {
  if (bands.length === 0) {
    return {
      annualRevenue: 0,
      affectedTaxpayers: 0,
      averageTaxPerTaxpayer: 0,
      revenueAsPercentGDP: 0,
    }
  }

  // Sort bands by threshold ascending
  const sorted = [...bands].sort((a, b) => a.threshold - b.threshold)

  let totalRevenue = 0

  // For each band, calculate revenue from the marginal rate applied
  // to wealth in that band's range
  for (let i = 0; i < sorted.length; i++) {
    const band = sorted[i]
    const nextThreshold = i < sorted.length - 1 ? sorted[i + 1].threshold : Infinity

    if (band.rate <= 0) continue

    // Excess wealth above this band's threshold
    const excessAboveThis = estimateExcessWealth(band.threshold)

    // Excess wealth above the next band's threshold (which will be taxed at a higher rate)
    const excessAboveNext = nextThreshold === Infinity ? 0 : estimateExcessWealth(nextThreshold)

    // Wealth in this band = excess above this threshold minus excess above next
    // But we also need to account for the number of taxpayers at each level
    // Simplified: revenue from this band's marginal rate on its slice.
    // Math.max(0, ...) is a fail-safe: excess wealth is monotonic in the threshold
    // (more wealth sits above a lower threshold), so this is always >= 0 today, but
    // the guard prevents a negative band slice if the empirical anchors ever drift.
    const wealthInBand = Math.max(0, excessAboveThis - excessAboveNext)
    const revenueFromBand = wealthInBand * band.rate

    totalRevenue += revenueFromBand
  }

  // Affected taxpayers are those above the lowest threshold
  const lowestThreshold = sorted[0].threshold
  const affectedTaxpayers = estimateTaxpayersAbove(lowestThreshold)

  const averageTax = affectedTaxpayers > 0 ? totalRevenue / affectedTaxpayers : 0
  const revenueAsPercentGDP = (totalRevenue / UK_GDP) * 100

  return {
    annualRevenue: Math.round(totalRevenue),
    affectedTaxpayers,
    averageTaxPerTaxpayer: Math.round(averageTax),
    revenueAsPercentGDP: Math.round(revenueAsPercentGDP * 100) / 100,
  }
}

// ============================================================
// FORMATTING HELPERS
// ============================================================

/**
 * Formats a large number as a compact GBP string.
 * e.g. 45_000_000_000 -> "£45 billion"
 */
export function formatRevenue(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000_000) {
    return `£${(value / 1_000_000_000_000).toFixed(1)} trillion`
  }
  if (abs >= 1_000_000_000) {
    return `£${(value / 1_000_000_000).toFixed(1)} billion`
  }
  if (abs >= 1_000_000) {
    return `£${(value / 1_000_000).toFixed(1)} million`
  }
  return `£${value.toLocaleString("en-GB")}`
}

/**
 * Formats a number of taxpayers compactly.
 * e.g. 2_810_000 -> "2.8 million"
 */
export function formatTaxpayers(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)} million`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(0)},000`
  }
  return value.toLocaleString("en-GB")
}

/**
 * Formats a threshold value compactly for display.
 * e.g. 5_000_000 -> "£5m"
 */
export function formatThreshold(value: number): string {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000
    return millions === Math.floor(millions) ? `£${millions}m` : `£${millions.toFixed(1)}m`
  }
  if (value >= 1_000) {
    return `£${(value / 1_000).toFixed(0)}k`
  }
  return `£${value}`
}

// ============================================================
// SPENDING COMPARISONS
// ============================================================

/**
 * One dated public figure for scale: NHS England's resource budget for 2023-24.
 * Source: NHS England, 2023/24 business plan (see SIMULATOR_SOURCES).
 */
export const NHS_ENGLAND_BUDGET = 168_800_000_000

/** States a revenue figure as a share of NHS England's 2023-24 budget, or null for none. */
export function getSpendingComparison(revenue: number): string | null {
  if (revenue <= 0) return null
  const percent = (revenue / NHS_ENGLAND_BUDGET) * 100
  const share = percent < 1 ? "less than 1%" : `about ${Math.round(percent)}%`
  return `For scale: ${share} of NHS England's 2023-24 resource budget of £168.8 billion.`
}

// ============================================================
// PRESET SCENARIOS
// ============================================================

export interface PresetScenario {
  name: string
  description: string
  bands: WealthTaxBand[]
}

export const PRESET_SCENARIOS: readonly PresetScenario[] = [
  {
    name: "Above £5m",
    description: "1% above £5m",
    bands: [{ threshold: 5_000_000, rate: 0.01 }],
  },
  {
    name: "Above £2m",
    description: "1% above £2m, 2% above £10m",
    bands: [
      { threshold: 2_000_000, rate: 0.01 },
      { threshold: 10_000_000, rate: 0.02 },
    ],
  },
  {
    name: "Above £1m",
    description: "1% above £1m, 2% above £5m, 3% above £10m",
    bands: [
      { threshold: 1_000_000, rate: 0.01 },
      { threshold: 5_000_000, rate: 0.02 },
      { threshold: 10_000_000, rate: 0.03 },
    ],
  },
]

// ============================================================
// CITATION
// ============================================================

export const SIMULATOR_SOURCES = {
  references: [
    {
      label:
        "Advani, Hughson and Tarrant (2021), Revenue and distributional modelling for a UK wealth tax, Table 1",
      url: "https://doi.org/10.1111/1475-5890.12280",
      accessDate: "2026-12-22",
    },
    {
      label: "Wealth Tax Commission (2020), A wealth tax for the UK",
      url: "https://www.ukwealth.tax/",
      accessDate: "2026-05-17",
    },
    {
      label: `ONS GDP at current market prices, ${UK_GDP_YEAR} (YBHA, QNA; release 2026-09-30)`,
      url: "https://www.ons.gov.uk/economy/grossdomesticproductgdp/timeseries/ybha/qna",
      accessDate: "2026-10-22",
    },
    {
      label: "NHS England 2023/24 business plan (resource budget, £168.8 billion)",
      url: "https://www.england.nhs.uk/long-read/our-2023-24-business-plan/",
      accessDate: "2026-12-22",
    },
  ],
  disclaimer:
    "This is a simplified model for illustration, not a forecast. It scales published estimates for adults, made with survey data for Great Britain from 2016 to 2018 and the 2020 Rich List of UK residents, so amounts today would differ. Revenue would depend on the design of the tax and on how people respond to it.",
} as const
