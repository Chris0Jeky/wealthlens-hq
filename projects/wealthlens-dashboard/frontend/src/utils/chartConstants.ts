export interface ChartMeta {
  readonly name: string
  readonly title: string
  readonly description: string
}

const CHARTS = {
  "wealth-shares": {
    name: "wealth-shares",
    title: "Wealth Shares — Top 1% and Top 10%",
    description: "Top 1% and 10% share of UK net personal wealth since 1820 (WID)",
  },
  "housing-affordability": {
    name: "housing-affordability",
    title: "Housing Affordability — Price-to-Earnings Ratios by Region",
    description: "House price to earnings ratio by region, 1997-2025 (ONS)",
  },
  "cgt-concentration": {
    name: "cgt-concentration",
    title: "Capital Gains Tax — Concentration by Size of Gain",
    description: "Capital gains concentration by size of gain (HMRC)",
  },
  "wealth-by-decile": {
    name: "wealth-by-decile",
    title: "Total Household Wealth by Decile",
    description: "Total net wealth by decile group in Great Britain (ONS WAS)",
  },
  "wealth-by-age": {
    name: "wealth-by-age",
    title: "Wealth by Age, Twelve Years On",
    description:
      "Median household wealth by age of the household head, 2006 to 2008 and 2018 to 2020 (ONS WAS)",
  },
  "productivity-pay": {
    name: "productivity-pay",
    title: "Productivity and Pay",
    description:
      "Output per hour (UK) and real average weekly earnings (Great Britain) since 2000 (ONS)",
  },
  "gdhi-by-region": {
    name: "gdhi-by-region",
    title: "Regional Disposable Income",
    description: "Gross disposable household income by UK region (ONS regional accounts)",
  },
  "tax-composition": {
    name: "tax-composition",
    title: "Tax Composition",
    description: "Cash receipts from five UK taxes (HMRC)",
  },
  "boe-rates": {
    name: "boe-rates",
    title: "Bank of England Rates",
    description:
      "Monthly-average official Bank Rate (BoE IUMABEDR) and CPI annual rate (ONS D7G7, MM23)",
  },
  "child-poverty": {
    name: "child-poverty",
    title: "Child Poverty",
    description:
      "Children in relative poverty after housing costs (DWP households below average income)",
  },
} as const satisfies Record<string, ChartMeta>

export type ChartName = keyof typeof CHARTS

export const CHART_METADATA: typeof CHARTS = CHARTS

export const SUPPORTED_CHART_NAMES: ReadonlySet<string> = new Set<ChartName>(
  Object.keys(CHARTS) as ChartName[],
)

export function isValidChart(name: string): name is ChartName {
  return SUPPORTED_CHART_NAMES.has(name)
}

/** Charted datasets that are not on the home page's dataset cards, so not in CHARTS. */
const OTHER_TITLES: Readonly<Record<string, string>> = {
  "wage-stagnation": "Median Weekly Pay",
  "inheritance-tax": "Inheritance Tax",
}

/** The name to show readers for a dataset; the slug itself is for addresses and files. */
export function datasetTitle(name: string): string {
  return isValidChart(name) ? CHART_METADATA[name].title : (OTHER_TITLES[name] ?? name)
}
