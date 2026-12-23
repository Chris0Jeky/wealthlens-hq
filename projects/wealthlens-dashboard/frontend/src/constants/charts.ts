export const VALID_CHART_NAMES = new Set([
  "wealth-shares",
  "housing-affordability",
  "wealth-by-decile",
  "cgt-concentration",
  "wage-stagnation",
  "inheritance-tax",
  "productivity-pay",
  "gdhi-by-region",
  "tax-composition",
  "boe-rates",
  "child-poverty",
  "wealth-by-age",
])

export interface WithdrawnChart {
  /** What the chart was called. */
  title: string
  /** Day it was taken down, YYYY-MM-DD. */
  date: string
  /** What the reader is told. Never repeats a figure from the chart. */
  reason: string
  /** Slug of a published chart that answers the same question from a source. */
  replacement?: string
}

/**
 * Charts taken off the site, so an old link or embed says why instead of "not
 * found". Keep these slugs out of VALID_CHART_NAMES: that keeps them off the
 * home page and out of the sitemap and prerender list.
 */
export const WITHDRAWN_CHARTS: Readonly<Record<string, WithdrawnChart>> = {
  "generational-wealth": {
    title: "Median wealth by generation at key ages",
    date: "2026-12-23",
    reason:
      "We took down the chart of wealth by generation on 23 December 2026. We could not match its figures to a published table, so please do not use them. It will come back only if a published source gives the figures.",
    replacement: "wealth-by-age",
  },
}

/** The withdrawal record for a slug, if that chart was taken down. */
export function withdrawnChart(slug: string): WithdrawnChart | undefined {
  return Object.prototype.hasOwnProperty.call(WITHDRAWN_CHARTS, slug)
    ? WITHDRAWN_CHARTS[slug]
    : undefined
}
