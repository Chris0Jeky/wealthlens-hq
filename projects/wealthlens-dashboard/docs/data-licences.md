# Data Sources and Licences

Last updated: 2026-12-23

Every dataset used in WealthLens charts is listed here with its licence and attribution requirements. See also `research/data-sources/data-source-registry.md` for the full source catalogue.

## Currently used in charts

| Dataset | Publisher | Licence | Attribution required | URL |
|---|---|---|---|---|
| World Inequality Database — UK wealth shares | WID.world | CC-BY 4.0 | Yes — "Source: WID.world" | https://wid.world/country/united-kingdom/ |
| Housing Affordability in England and Wales | ONS | OGL v3.0 | Yes — "Source: ONS" | https://www.ons.gov.uk/peoplepopulationandcommunity/housing/datasets/ratioofhousepricetoworkplacebasedearningslowerquartileandmedian |
| Total Wealth in Great Britain (WAS) | ONS | OGL v3.0 | Yes — "Source: ONS" | https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/latest |
| Wealth by age of household reference person (WAS ad hoc 006054 and 14240, with CPIH deflators from Total wealth Table 2.15) | ONS | OGL v3.0 | Yes, "Source: ONS" | https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020 |
| Capital Gains Tax Statistics | HMRC | OGL v3.0 | Yes — "Contains public sector information licensed under the Open Government Licence v3.0" | https://www.gov.uk/government/statistics/capital-gains-tax-statistics |
| Inheritance Tax liabilities statistics | HMRC | OGL v3.0 | Yes — "Contains public sector information licensed under the Open Government Licence v3.0" | https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics |
| Regional Gross Disposable Household Income | ONS | OGL v3.0 | Yes — "Source: ONS" | https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome/datasets/regionalgrossdisposablehouseholdincomegdhi |
| Tax and NIC Receipts | HMRC | OGL v3.0 | Yes — "Contains public sector information licensed under the Open Government Licence v3.0" | https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk |
| Bank Rate and CPI Inflation | Bank of England | OGL v3.0 | Yes — "Source: Bank of England" | https://www.bankofengland.co.uk/boeapps/database/ |
| Real Wage Stagnation | ONS | OGL v3.0 | Yes — "Source: ONS ASHE" | https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/allemployeesashetable1 |
| Child Poverty by Region | DWP Households Below Average Income (HBAI), tables 4.16ts and 4.17ts | OGL v3.0 | Yes, "Source: DWP HBAI" | https://www.gov.uk/government/statistics/households-below-average-income-for-financial-years-ending-1995-to-2025 |
| Productivity-Pay Gap | ONS (Labour Productivity & AWE) | OGL v3.0 | Yes — "Source: ONS" | https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity/timeseries/lzvb/prdy/data |

> The "Families and households in Great Britain: 2022" (ONS, OGL v3.0) dataset is a
> simulator/synth-generator anchor, not a chart — it is listed under "Currently used
> in tools" below.

## Currently used in tools

| Tool | Estimate/source | Publisher | Licence | Access date | URL |
|---|---|---|---|---|---|
| The night map | Local Authority Districts (December 2025) Boundaries UK BUC | ONS, contains OS data | OGL v3.0, "Contains OS data © Crown copyright and database right 2025" | 2026-12-23 | https://www.arcgis.com/home/item.html?id=837dd9c41a7b458c974caf6e4ca56e7b |
| The night map | House price to workplace-based earnings ratio, Table 5c (release 2026-03-26) | ONS | OGL v3.0 | 2026-12-23 | https://www.ons.gov.uk/peoplepopulationandcommunity/housing/datasets/ratioofhousepricetoworkplacebasedearningslowerquartileandmedian |
| Wealth tax simulator | Total wealth and household wealth distribution anchors | ONS | OGL v3.0 | 2026-05-16 | https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2018tomarch2020 |
| Wealth tax simulator | UK GDP at current market prices, 2023 (YBHA, QNA, release 2026-09-30), denominator for revenue as % of GDP | ONS | OGL v3.0 | 2026-10-22 | https://www.ons.gov.uk/economy/grossdomesticproductgdp/timeseries/ybha/qna |
| WealthLens-Sim synth generator | WAS total wealth, median, top-decile/top-1% thresholds, wealth component shares | ONS | OGL v3.0 | 2026-05-30 | https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain |
| WealthLens-Sim synth generator | Great Britain household count and nation shares | ONS | OGL v3.0 | 2026-05-30 | https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/families/datasets/householdsbytypeofhouseholdandfamilyregionsofenglandandgbconstituentcountries/2022 |
| Wealth tax simulator | Threshold taxpayer counts and taxable-base revenue modelling | Fiscal Studies / Wealth Tax Commission authors | CC-BY 4.0 | 2026-05-17 | https://doi.org/10.1111/1475-5890.12280 |
| Wealth tax simulator | Wealth tax design context and behavioural caveats | Wealth Tax Commission | CC-BY 4.0 | 2026-05-17 | https://www.ukwealth.tax/ |
| Wealth tax simulator | NHS England resource budget comparison | NHS England | OGL v3.0 | 2026-05-17 | https://www.england.nhs.uk/long-read/our-2023-24-business-plan/ |
| Wealth tax simulator | Social housing grant funding comparison | Shelter / Cebr | Source attribution required | 2026-05-17 | https://england.shelter.org.uk/media/press_release/investing_in_social_housing_could_add_over_50bn_to_the_economy_ |
| Wealth tax simulator | Higher education funding comparison | Institute for Fiscal Studies | Source attribution required | 2026-05-17 | https://ifs.org.uk/articles/labours-higher-education-proposals-will-cost-ps8bn-year-although-increase-deficit-more |
| Wealth tax simulator | Free school meals comparison | Institute for Fiscal Studies | Source attribution required | 2026-05-17 | https://ifs.org.uk/articles/benefits-and-costs-expanding-access-free-school-meals-will-grow-over-time |

## Provenance notes

- Bank Rate and CPI: both official CSV sources accessed 2026-10-22, updated monthly.
  Join monthly observations from 2000 onwards over common coverage. IADB month-end
  dates label the monthly average Bank Rate; chart dates label the same month as
  YYYY-MM-01. No interpolation or forward fill is applied to official observations.

- Inheritance Tax chart: HMRC Inheritance Tax Statistics 2021-22, Table 12.1 ("Estates notified and liable to IHT"), accessed 2026-05-16, transformed into `frontend/public/data/inheritance-tax.json`.

## Licence summaries

### OGL v3.0 (Open Government Licence)

- **Permits:** copy, publish, distribute, transmit, adapt, exploit commercially and non-commercially
- **Requires:** acknowledge the source
- **Full text:** https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

### CC-BY 4.0 (Creative Commons Attribution)

- **Permits:** share, adapt, commercial use
- **Requires:** give appropriate credit, indicate changes, link to licence
- **Full text:** https://creativecommons.org/licenses/by/4.0/

### CC BY-NC-ND 4.0 (Attribution-NonCommercial-NoDerivatives)

- **Permits:** copy and redistribute the material unmodified
- **Forbids:** commercial use; distributing modified or derived material
- **Requires:** give appropriate credit, link to licence, indicate if changes were made
- **Applies to:** Resolution Foundation publications
- **Full text:** https://creativecommons.org/licenses/by-nc-nd/4.0/

## WealthLens output licence

- Dashboard, API, and pipeline code: GPL-3.0-only (see the repository root `LICENSE` and `LICENSING.md`)
- Chart images and visualisations: CC-BY 4.0
- When sharing WealthLens charts, please credit "WealthLens UK" and link to the source data
