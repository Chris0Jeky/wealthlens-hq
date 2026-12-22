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
    subtitle: "The top 10% hold 57% of all household wealth",
    source: "World Inequality Database (WID)",
    sourceAccessDate: "2026-05-14",
  },
  "housing-affordability": {
    title: "The Housing Crisis in Numbers",
    subtitle: "House prices are 8.3x average earnings — up from 3.5x in 1997",
    source: "ONS Housing Affordability Dataset",
    sourceAccessDate: "2026-05-14",
  },
  "wealth-by-decile": {
    title: "Wealth by Decile",
    subtitle: "The bottom 50% of households hold just 9% of total wealth",
    source: "ONS Wealth and Assets Survey",
    sourceAccessDate: "2026-05-14",
  },
  "cgt-concentration": {
    title: "Who Pays Capital Gains Tax?",
    subtitle: "78% of CGT is paid by just 5,000 individuals each year",
    source: "HMRC Capital Gains Tax Statistics",
    sourceAccessDate: "2026-05-14",
  },
  "wage-stagnation": {
    title: "Median Weekly Pay",
    subtitle:
      "In 2024 prices, median weekly pay fell about 8% from 2008 to 2012 and was near its 2008 level in 2024",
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
    subtitle: "Disposable income varies sharply across UK regions",
    source: "ONS Regional Gross Disposable Household Income",
    sourceAccessDate: "2026-05-16",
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
    subtitle: "After housing costs, 2021/22 to 2023/24 average",
    source: "DWP HBAI, tables 4.16ts and 4.17ts",
    sourceAccessDate: "2026-10-22",
  },
  "generational-wealth": {
    title: "The Generational Wealth Gap",
    subtitle: "Median household wealth differs sharply by generation",
    source: "Resolution Foundation and ONS WAS",
    sourceAccessDate: "2026-05-16",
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
