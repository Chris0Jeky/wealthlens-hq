# WAS Caveats and Methodology Notes

Last updated: 2026-12-25

This file documents known issues with the ONS Wealth and Assets Survey that must be addressed in any WealthLens chart sourced from WAS data.

## Accreditation Suspended (June 2025)

The Office for Statistics Regulation (OSR) suspended the WAS's accredited official statistics status in June 2025 (Assessment Report 396), at ONS's request, for Round 8 and later releases until ONS asks for re-assessment. The main concern was the fall in response, from 66% in Wave 4 (July 2012 - June 2014) to 43% in Round 8 (April 2020 - March 2022). ONS first published 41% for Round 8 and corrected it on 13 October 2026 (survey guide, Table 2, https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/debt/methodologies/wealthandassetssurveyqmi, accessed 2026-12-22).

**What this means for WealthLens:**
- WAS data is still published and usable, but it no longer carries the "National Statistics" quality mark.
- Any chart sourced from WAS must carry a visible caveat: "Source: ONS Wealth and Assets Survey. Note: the survey had its accredited official statistics status suspended in June 2025 (declining response rates)."
- Do not present WAS figures as definitive without noting this limitation.

## DB Pension Methodology Change (December 2024)

In December 2024, ONS changed how it values defined-benefit pensions in the WAS, cutting measured UK total wealth by approximately £2.3 trillion. This is a methodology change, not an actual change in wealth — the underlying pensions are the same.

**What this means for WealthLens:**
- Time-series charts spanning the methodology change must note the break.
- Do not compare pre-change and post-change figures without adjustment.
- Clearly state which methodology is used in chart metadata.

## Private Pension Errors, April 2018 to March 2022 (December 2026)

On 3 December 2026 ONS put a notice on the total wealth tables this project cites. Some hybrid and other retained pensions were put in the wrong category, so their wealth was counted twice or left out of totals, and some active defined benefit pensions were not capped at a retirement age of 70. Only April 2018 to March 2022 (Rounds 7 and 8) is affected. ONS will publish corrected tables with its next full back series, and has not said how large the changes are (https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain, accessed 2026-12-25).

**What this means for WealthLens:**
- Every page that shows an April 2018 to March 2022 figure from the survey says so, through `WAS_PENSION_CORRECTION` in `frontend/src/constants/wasCaveat.ts`.
- Do not guess the size or direction of the change.
- When the corrected tables are out, refresh the figures and remove the sentence in the same change.

## Top-Tail Undercoverage (~£800bn)

The WAS systematically undercounts the wealthiest households. Estimates suggest ~£800bn in top-tail wealth is missing. This is because:
- Ultra-high-net-worth individuals are unlikely to respond to surveys.
- The WAS does not oversample the top tail (unlike the US Survey of Consumer Finances).
- Response rates are lowest among the wealthiest postcodes.

**How to correct:**
- The canonical correction is Pareto adjustment combining WAS with the Sunday Times Rich List (Vermeulen 2018; Tippet & Wildauer 2024 PEGFA Greenwich reconstruction).
- The `gpinter` R package (generalised Pareto interpolation) from WID can be used to reconstruct fine-grained distributions from coarse public tables.
- WealthLens should offer a source toggle on wealth charts: ONS WAS (raw) / WID DINA / RF corrected — treating source disagreement as a feature, not a bug.

## Key References

- OSR Assessment Report 396 (June 2025) — accreditation suspended
- Vermeulen (2018) "How fat is the top tail of the wealth distribution?" *Review of Income and Wealth*
- Tippet & Wildauer (2024) PEGFA Greenwich — reconstructed Sunday Times Rich List 1989-2024
- Crawford, Innes & O'Dea (2016) IFS WAS foundational paper, *Fiscal Studies* 37(1)
- Blake & Orszag (1999) — historical wealth-to-GDP reconstruction

## Standard Caveat Text for Charts

Use this text (or a shortened version) on any WAS-sourced chart:

> Source: ONS Wealth and Assets Survey, Round 8 (April 2020 - March 2022). The survey had its accredited official statistics status suspended in June 2025 (declining response rates). The survey is known to undercount top-tail wealth by an estimated £800bn. See our methodology notes for details.

## Measurement Units to Always State

Every wealth chart must explicitly state:
- **Unit:** households, adults, or taxpayers (these are different populations)
- **Measure:** AHC or BHC (after/before housing costs) for income; net or gross for wealth
- **Currency:** nominal or real (CPI/RPI-adjusted), and base year if real
- **Tax treatment:** pre-tax or post-tax (for income)
- **Geography:** GB (WAS) or UK (other sources) — WAS excludes Northern Ireland

## Gini vs Palma

- The Gini coefficient is the most commonly cited inequality measure but has known limitations: it is not subgroup-decomposable and is more sensitive to transfers around the mode than to changes at the tails.
- The Palma ratio (top 10% share / bottom 40% share) is more policy-relevant and more sensitive to the extremes that actually drive politics.
- **WealthLens policy:** report both Gini and Palma on any inequality chart. For international comparisons, always state whether figures are PPP or MER.
