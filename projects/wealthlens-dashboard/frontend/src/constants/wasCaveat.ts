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
