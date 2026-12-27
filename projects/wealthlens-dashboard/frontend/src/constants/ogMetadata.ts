/**
 * OG image metadata for each chart page.
 *
 * Maps chart slugs (matching VALID_CHART_NAMES) to title and subtitle
 * used when generating Open Graph preview images at build time.
 *
 * Subtitles should be source-backed headline statistics.
 * Update these when underlying data refreshes.
 */

import { VALID_CHART_NAMES } from "./charts"
import { WAS_PENSION_CORRECTION_SHORT } from "./wasCaveat"

export interface OgMetadataEntry {
  /** Headline displayed on the OG image (serif, large) */
  title: string
  /** Supporting statistic or description (smaller text) */
  subtitle: string
  /** Data source attribution */
  source: string
  /** Date the source data was last accessed (YYYY-MM-DD) */
  sourceAccessDate: string
}

export const OG_METADATA: Record<string, OgMetadataEntry> = {
  "wealth-shares": {
    title: "Who Owns the UK?",
    subtitle: "The top 10% of adults hold 57% of net personal wealth (WID, 2025)",
    source: "World Inequality Database (WID)",
    sourceAccessDate: "2026-12-22",
  },
  "housing-affordability": {
    title: "House Price to Earnings Ratios",
    subtitle:
      "England and Wales: the median house price was 7.55 times median earnings in 2025 and 3.55 times in 1997 (ONS)",
    source: "ONS house price to workplace-based earnings ratio, Table 1c (median)",
    sourceAccessDate: "2026-12-22",
  },
  "wealth-by-decile": {
    title: "Wealth by Decile",
    subtitle:
      "The poorest five deciles of households held 9.8% of total household wealth in Great Britain in April 2020 to March 2022; the richest decile held 40.7%. " +
      WAS_PENSION_CORRECTION_SHORT,
    source: "ONS Wealth and Assets Survey",
    sourceAccessDate: "2026-05-14",
  },
  "wealth-by-age": {
    title: "The Same Age, Twelve Years On",
    subtitle:
      "Households headed by someone aged 25 to 34 had a median £76,800 in 2018 to 2020 and £78,300 in 2006 to 2008, in the same prices. ONS has found errors in some pensions for 2018 to 2020, so that figure may change.",
    source: "ONS Wealth and Assets Survey, ad hoc 006054 and 14240",
    sourceAccessDate: "2026-12-23",
  },
  "cgt-concentration": {
    title: "Capital Gains by Size of Gain",
    subtitle:
      "In 2024-25, individuals with gains of £2m or more were 1.5% of those with a CGT liability and made 54.5% of gains (HMRC)",
    source: "HMRC Capital Gains Tax Statistics, Table 2.1a (2024-25)",
    sourceAccessDate: "2026-12-22",
  },
  "wage-stagnation": {
    title: "Median Weekly Pay",
    subtitle:
      "In 2024 prices, median weekly pay fell about 8% from 2008 to 2012 and in 2025 was about 1% above 2008",
    source: "ONS Annual Survey of Hours and Earnings, Table 1.1a",
    sourceAccessDate: "2026-12-22",
  },
  "productivity-pay": {
    title: "Output per Hour and Real Pay",
    subtitle:
      "Since 2000, output per hour rose about 34% and real average weekly earnings about 24% (2025)",
    source: "ONS output per hour (LZVB) and AWE (KAB9) deflated by CPIH (L522)",
    sourceAccessDate: "2026-12-22",
  },
  "gdhi-by-region": {
    title: "Regional Disposable Income",
    subtitle:
      "In 2024, disposable income per head ranged from £16,786 (Leicester) to £84,292 (Westminster and City of London)",
    source: "ONS Regional Gross Disposable Household Income",
    sourceAccessDate: "2026-12-22",
  },
  "tax-composition": {
    title: "Cash Receipts from Five Taxes",
    subtitle:
      "In 2025-26, Income Tax and NICs were 91.7% of receipts from five UK taxes and CGT, IHT and SDLT 8.3% (HMRC)",
    source: "HMRC tax receipts and NIC statistics (NS_Table.ods)",
    sourceAccessDate: "2026-12-22",
  },
  "boe-rates": {
    title: "Monthly Bank Rate and Inflation",
    subtitle: "Monthly average of official Bank Rate (IUMABEDR) and CPI annual rate (D7G7, MM23)",
    source: "BoE IUMABEDR / ONS D7G7 (MM23)",
    sourceAccessDate: "2026-11-25",
  },
  "child-poverty": {
    title: "Child Poverty by Region",
    subtitle: "After housing costs, 2022/23 to 2024/25 average",
    source: "DWP HBAI, tables 4.16ts and 4.17ts",
    sourceAccessDate: "2026-12-22",
  },
  "inheritance-tax": {
    title: "Who Pays Inheritance Tax?",
    subtitle: "4.72% of UK deaths in 2023-24 led to an inheritance tax charge (HMRC Table 12.1)",
    source: "HMRC Inheritance Tax Statistics",
    sourceAccessDate: "2026-12-22",
  },
}

/**
 * Validate that every chart in VALID_CHART_NAMES has OG metadata.
 * This is checked at test time to prevent missing images.
 */
export function getChartsMissingOgMetadata(): string[] {
  const missing: string[] = []
  for (const chartName of VALID_CHART_NAMES) {
    if (!(chartName in OG_METADATA)) {
      missing.push(chartName)
    }
  }
  return missing
}
