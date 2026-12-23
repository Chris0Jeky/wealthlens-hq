# Data Licences and Source Citations

Last updated: 2026-12-23

Every dataset used in WealthLens UK must document its source, licence, URL, and the date it was accessed. This file is the central reference. Static `.meta.json` sidecars live in `automation/data-pipelines/metadata/`; some pipelines (e.g. child poverty) generate their sidecar at runtime into `data/processed/`.

## World Inequality Database (WID)

- **Dataset:** `wid_wealth_shares_gb.csv`
- **Description:** Top 1% and top 10% wealth shares in Great Britain
- **URL:** <https://wid.world/>
- **Licence:** CC-BY
- **Access date:** 2026-05-14
- **Update frequency:** Annual

## ONS — Housing Affordability

- **Dataset:** `ons_housing_affordability_by_region.csv`
- **Description:** Median house price to workplace-based earnings ratio by UK region
- **URL:** <https://www.ons.gov.uk/peoplepopulationandcommunity/housing/datasets/ratioofhousepricetoworkplacebasedearningslowerquartileandmedian>
- **Licence:** Open Government Licence v3.0
- **Access date:** 2026-05-14
- **Update frequency:** Annual (March)

## ONS: council boundaries

- **Dataset:** `frontend/src/assets/maps/councils.json`, drawn by `automation/data-pipelines/build_council_map.py`
- **Description:** Local Authority Districts (December 2025) Boundaries UK BUC, England and Wales, corners rounded to 250 metres. Drawn on `/tools/night-map` and in the share picture of each council (`frontend/scripts/council-picture.ts`) with the council ratios (Table 5c) of the dataset above, released 2026-03-26
- **URL:** <https://www.arcgis.com/home/item.html?id=837dd9c41a7b458c974caf6e4ca56e7b>
- **Licence:** [Open Government Licence v3.0](https://www.ons.gov.uk/methodology/geography/licences)
- **Attribution:** "Source: Office for National Statistics licensed under the Open Government Licence v3.0. Contains OS data © Crown copyright and database right 2025"
- **Access date:** 2026-12-23
- **Update frequency:** When councils change

## ONS — Wealth and Assets Survey

- **Dataset:** `ons_wealth_by_decile.csv`
- **Description:** Total net household wealth by decile in Great Britain
- **URL:** <https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain>
- **Licence:** Open Government Licence v3.0
- **Access date:** 2026-05-14
- **Update frequency:** Biennial (suspended — WAS lost accredited-official-statistics status, June 2025)

## ONS: wealth by age of household reference person

- **Dataset:** `wealth_by_age.csv`
- **Description:** Median total household wealth by age of the household reference person, Great Britain, July 2006 to June 2008 and April 2018 to March 2020
- **URL (2006-08, ad hoc 006054, released 2016-08-25):** <https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/006054breakdownoftotalwealthbyagebandjuly2006tojune2014>
- **URL (2018-20, ad hoc 14240, released 2022-02-03, corrected 2025-05-16):** <https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020>
- **URL (CPIH deflators, Total wealth Table 2.15, published 2025-01-24):** <https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain>
- **Licence:** Open Government Licence v3.0
- **Access date:** 2026-12-23
- **Update frequency:** One-off comparison; ONS may correct the 2018-20 figures

## ONS: average weekly earnings

- **Source:** Office for National Statistics (ONS), Average Weekly Earnings, whole economy
- **Description:** Average total weekly pay in Great Britain, in 2015 prices (series A3WX) and in the money of the day (series KAB9), with the CPIH and CPI indices (series L522 and D7BT)
- **URL:** <https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/timeseries/a3wx/lms>
- **Licence:** [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- **Attribution:** "Source: Office for National Statistics licensed under the Open Government Licence v3.0"
- **Access date:** 2026-12-23

## HMRC — Capital Gains Tax Statistics

- **Dataset:** `hmrc_cgt_concentration.csv`
- **Description:** Capital gains distribution by size of gain (Table 2). The page `/tools/capital-gains-guess` also uses its tax, trust and earlier-year figures
- **URL:** <https://www.gov.uk/government/statistics/capital-gains-tax-statistics>
- **Licence:** Open Government Licence v3.0
- **Access date:** 2026-12-23 (release of 27 August 2026)
- **Update frequency:** Annual

## Bank of England — Base Rate and CPI

- **Dataset:** `boe_rates.csv`
- **Description:** Bank of England base rate and ONS CPI annual inflation rate
- **URL (BoE):** <https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp>
- **URL (ONS CPI):** <https://www.ons.gov.uk/economy/inflationandpriceindices/bulletins/consumerpriceinflation/latest>
- **Licence:** Open Government Licence v3.0
- **Access date:** 2026-05-15
- **Update frequency:** Monthly (CPI), ad-hoc (base rate)
