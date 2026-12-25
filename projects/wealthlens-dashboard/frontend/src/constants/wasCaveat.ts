/**
 * Shared wording for the June-2025 Wealth and Assets Survey accreditation-loss
 * caveat on the interactive /tools/* surfaces.
 *
 * Mandated by research/methodology/was-caveats.md ("Any chart sourced from WAS
 * must carry a visible caveat") and the dashboard region CLAUDE.md, which also
 * requires the caveat to be wired to the figure via aria-describedby. The OSR
 * suspended accredited official statistics status in June 2025 (Assessment
 * Report 396) at ONS's request, for Round 8 (2020 to 2022) and later releases.
 *
 * The clause is a predicate so each tool can compose it into its own sentence
 * ("the Wealth and Assets Survey had its ..." / "..., which had its ...") while the
 * disclosed fact stays worded identically everywhere.
 */
export const WAS_ACCREDITATION_LOSS =
  "had its accredited official statistics status suspended in June 2025 (declining response rates)"

/**
 * ONS notice of 3 December 2026 on the workbook the site cites for this survey: some private
 * pensions were counted twice, left out, or given a retirement age above 70. It affects
 * April 2018 to March 2022 only, and ONS will publish corrected tables with its next full
 * back series.
 * https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain
 * (accessed 2026-12-25)
 *
 * Shown on every page that gives a figure from the affected period. Remove it when the site
 * moves to the corrected tables.
 */
export const WAS_PENSION_CORRECTION =
  "ONS said on 3 December 2026 that errors in some private pensions affect its figures for April 2018 to March 2022. It will publish corrected tables, so these figures may change."

/** For a card or a glossary line that quotes one affected figure and has no room for more. */
export const WAS_PENSION_CORRECTION_SHORT = "ONS will publish corrected tables for this period."

/**
 * What a dataset page says above its table, keyed by dataset slug. The two datasets that come
 * from the affected period are listed here; every other dataset page says nothing.
 */
export const WAS_DATASET_NOTES: Readonly<Record<string, string>> = {
  "wealth-by-decile": `These figures are for April 2020 to March 2022. The Wealth and Assets Survey ${WAS_ACCREDITATION_LOSS}. ${WAS_PENSION_CORRECTION}`,
  "wealth-by-age": `The later figures are for April 2018 to March 2020. ${WAS_PENSION_CORRECTION}`,
}
