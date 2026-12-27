<script setup lang="ts">
/**
 * MethodologyView — transparency page explaining data pipeline, sources,
 * quality checks, limitations, update schedule, verification, and privacy.
 *
 * Route: /methodology
 */

import { DATASET_PROVENANCE } from "@/constants/datasetProvenance"
import { WAS_PENSION_CORRECTION } from "@/constants/wasCaveat"
import { usePageMeta } from "@/composables/usePageMeta"
import { datasetTitle } from "@/utils/chartConstants"
import { SITE_URL } from "@/constants/site"
import childPovertySource from "../../public/data/child-poverty-metadata.json"

usePageMeta({
  title: "Methodology",
  description:
    "How WealthLens UK collects, validates, and presents UK wealth inequality data. Every published dataset names its source, with a link and access date.",
  url: `${SITE_URL}/methodology`,
})

/**
 * Total household wealth by nation: ONS Table 2.7 (April 2020 to March 2022) beside the
 * synthetic population behind the committed simulator files (2,000 households, seed 20).
 * automation/data-pipelines/tests/test_simulator_dashboards.py recomputes the model columns.
 */
const NATION_GAPS = [
  { nation: "England", onsBn: 11952, modelBn: 11764, gap: -2, households: 1741, aboveMillion: 215 },
  { nation: "Scotland", onsBn: 1042, modelBn: 797, gap: -23, households: 160, aboveMillion: 11 },
  { nation: "Wales", onsBn: 574, modelBn: 743, gap: 29, households: 99, aboveMillion: 13 },
]

function nationGap(percent: number): string {
  return `${percent < 0 ? "\u2212" : "+"}${Math.abs(percent)}%`
}

/** Dataset source citation used in the template. */
interface DatasetSource {
  name: string
  description: string
  source: string
  sourceUrl: string
  sourceUrls?: string[]
  accessDate: string
  updateFrequency: string
}

/**
 * Descriptive citation fields per dataset (one per routed chart). The update
 * cadence is intentionally omitted here and injected from the shared
 * DATASET_PROVENANCE map below, so this page and the Data Sources table can
 * never disagree on a dataset's frequency.
 */
const DATASET_CITATIONS: Omit<DatasetSource, "updateFrequency">[] = [
  {
    name: "wealth-shares",
    description: "Top 1%/10% wealth shares in the UK",
    source: "World Inequality Database",
    sourceUrl: "https://wid.world/",
    accessDate: "2026-12-22",
  },
  {
    name: "housing-affordability",
    description: "House price to earnings ratio by region",
    source: "ONS",
    sourceUrl:
      "https://www.ons.gov.uk/peoplepopulationandcommunity/housing/datasets/ratioofhousepricetoworkplacebasedearningslowerquartileandmedian",
    accessDate: "2026-05-14",
  },
  {
    name: "wealth-by-decile",
    description: "Total net wealth by decile",
    source: "ONS Wealth and Assets Survey",
    sourceUrl:
      "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
    accessDate: "2026-05-14",
  },
  {
    name: "wealth-by-age",
    description:
      "Median household wealth by age of the household head, 2006 to 2008 and 2018 to 2020",
    source: "ONS ad hoc 006054 and 14240, with CPIH deflators from Total wealth Table 2.15",
    sourceUrl:
      "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020",
    sourceUrls: [
      "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/006054breakdownoftotalwealthbyagebandjuly2006tojune2014",
      "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020",
      "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
    ],
    accessDate: "2026-12-23",
  },
  {
    name: "cgt-concentration",
    description: "Capital gains by size of gain",
    source: "HMRC",
    sourceUrl: "https://www.gov.uk/government/statistics/capital-gains-tax-statistics",
    accessDate: "2026-12-22",
  },
  {
    name: "productivity-pay",
    description:
      "UK output per hour and real average weekly earnings in Great Britain, both 100 in 2000",
    source: "ONS output per hour (LZVB) & ONS AWE (KAB9) deflated by CPIH (L522)",
    sourceUrl:
      "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity/timeseries/lzvb/prdy",
    accessDate: "2026-12-22",
  },
  {
    name: "gdhi-by-region",
    description: "Gross disposable household income per head by region",
    source: "ONS Regional GDHI",
    sourceUrl:
      "https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome/datasets/regionalgrossdisposablehouseholdincomegdhi",
    accessDate: "2026-12-22",
  },
  {
    name: "tax-composition",
    description: "UK tax revenue composition: work taxes vs wealth taxes",
    source: "HMRC Tax and NIC Receipts",
    sourceUrl: "https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk",
    accessDate: "2026-12-22",
  },
  {
    name: "boe-rates",
    description:
      "Monthly average of official Bank Rate (BoE IUMABEDR) and CPI annual inflation (ONS D7G7, MM23).",
    source: "Bank of England IUMABEDR / ONS D7G7 (MM23)",
    sourceUrl:
      "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUMABEDR&CSVF=TN&UsingCodes=Y&VFD=N&Datefrom=01%2FJan%2F2000&Dateto=01%2FDec%2F2099&VPD=Y",
    sourceUrls: [
      "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUMABEDR&CSVF=TN&UsingCodes=Y&VFD=N&Datefrom=01%2FJan%2F2000&Dateto=01%2FDec%2F2099&VPD=Y",
      "https://www.ons.gov.uk/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7g7/mm23",
    ],
    accessDate: __WL_BOE_SNAPSHOT__.accessed,
  },
  {
    name: "child-poverty",
    description: childPovertySource.description,
    source: childPovertySource.source,
    sourceUrl: childPovertySource.download_url,
    accessDate: childPovertySource.access_date,
  },
  {
    name: "wage-stagnation",
    description: "Median gross weekly pay, all employees, nominal and in 2024 prices (£/week)",
    source: "ONS Annual Survey of Hours and Earnings (ASHE), Table 1.1a, with CPI D7BT",
    sourceUrl:
      "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/allemployeesashetable1",
    accessDate: "2026-12-22",
  },
  {
    name: "inheritance-tax",
    description: "Share of UK deaths with an inheritance tax charge, and tax due by estate size",
    source: "HMRC Inheritance Tax liabilities statistics, Table 12.1",
    sourceUrl: "https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics",
    accessDate: "2026-12-22",
  },
]

/**
 * Full citations with the update cadence merged in from the shared source of
 * truth. Falls back to an em dash if a slug ever lacks a provenance entry (the
 * datasetProvenance.test.ts keyset guard prevents that in practice).
 */
const datasets: DatasetSource[] = DATASET_CITATIONS.map((d) => ({
  ...d,
  updateFrequency: DATASET_PROVENANCE[d.name]?.updateFrequency ?? "—",
}))
</script>

<template>
  <div class="methodology-page">
    <!-- Breadcrumb -->
    <nav class="crumb" aria-label="Breadcrumb">
      <ol class="crumb__list">
        <li class="crumb__item">
          <router-link to="/" class="crumb__link">Home</router-link>
          <span class="crumb__sep" aria-hidden="true">/</span>
        </li>
        <li class="crumb__item">
          <span class="crumb__current" aria-current="page">Methodology</span>
        </li>
      </ol>
    </nav>

    <article class="methodology-content">
      <header class="methodology-header">
        <h1 class="methodology-title">Methodology</h1>
        <p class="methodology-subtitle">
          How we collect, validate, and present UK wealth inequality data. Every published dataset
          names its source, with a link and access date. The simulators are models, and say so.
        </p>
      </header>

      <hr class="wl-rule-thick" />

      <!-- 1. Data Pipeline Process -->
      <section class="methodology-section" aria-labelledby="pipeline-heading">
        <span class="wl-eyebrow">How it works</span>
        <h2 id="pipeline-heading" class="section-heading">Data Pipeline Process</h2>
        <p class="section-body">
          Data flows through five stages from official source to rendered chart:
        </p>
        <ol class="pipeline-steps">
          <li class="pipeline-step">
            <strong class="step-label">Fetch</strong>
            <span class="step-desc">
              Python scripts download data files from official and academic sources (ONS, HMRC, Bank
              of England, WID). A few tables are copied from the official publication by hand.
            </span>
          </li>
          <li class="pipeline-step">
            <strong class="step-label">Validate</strong>
            <span class="step-desc">
              Column presence, data types, and expected ranges are checked. Malformed or missing
              files halt the pipeline with a clear error.
            </span>
          </li>
          <li class="pipeline-step">
            <strong class="step-label">Process</strong>
            <span class="step-desc">
              Raw data is cleaned and written to standard CSV files. Calculations are limited to
              steps such as rebasing to an index or adjusting for prices. If a source cannot be
              reached, the last good data is used.
            </span>
          </li>
          <li class="pipeline-step">
            <strong class="step-label">Serve</strong>
            <span class="step-desc">
              This site publishes the files as JSON with their source details. Developers can also
              run the FastAPI backend, which serves the same data.
            </span>
          </li>
          <li class="pipeline-step">
            <strong class="step-label">Render</strong>
            <span class="step-desc">
              The Vue 3 frontend reads those files and draws the charts.
            </span>
          </li>
        </ol>
      </section>

      <hr class="wl-rule" />

      <!-- 2. Source Citations -->
      <section class="methodology-section" aria-labelledby="sources-heading">
        <span class="wl-eyebrow">Provenance</span>
        <h2 id="sources-heading" class="section-heading">Source Citations</h2>
        <p class="section-body">
          Of the 12 datasets, eleven come from official statistics and one from an academic
          database. Each entry below gives the source name, URL, access date, and update frequency.
        </p>
        <div class="sources-grid">
          <article v-for="ds in datasets" :key="ds.name" class="source-card">
            <h3 class="source-card__name">{{ datasetTitle(ds.name) }}</h3>
            <p class="source-card__desc">{{ ds.description }}</p>
            <dl class="source-card__meta">
              <div class="source-card__row">
                <dt>Source</dt>
                <dd>{{ ds.source }}</dd>
              </div>
              <div class="source-card__row">
                <dt>URL</dt>
                <dd>
                  <a
                    v-for="url in ds.sourceUrls ?? [ds.sourceUrl]"
                    :key="url"
                    :href="url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="source-card__link"
                    >{{ url }}</a
                  >
                </dd>
              </div>
              <div class="source-card__row">
                <dt>Accessed</dt>
                <dd class="source-card__date">{{ ds.accessDate }}</dd>
              </div>
              <div class="source-card__row">
                <dt>Updates</dt>
                <dd>{{ ds.updateFrequency }}</dd>
              </div>
            </dl>
          </article>
        </div>
      </section>

      <hr class="wl-rule" />

      <!-- 3. Data Quality -->
      <section class="methodology-section" aria-labelledby="quality-heading">
        <span class="wl-eyebrow">Integrity</span>
        <h2 id="quality-heading" class="section-heading">Data Quality</h2>
        <p class="section-body">
          Every dataset passes automated quality checks before it reaches the API:
        </p>
        <ul class="quality-list">
          <li>
            <strong>Column validation</strong> — expected columns must be present with correct
            names. Missing or renamed columns halt the pipeline.
          </li>
          <li>
            <strong>NaN handling</strong> — null and missing values are explicitly detected. They
            are preserved as <code>null</code> in JSON responses rather than silently dropped or
            filled.
          </li>
          <li>
            <strong>Type enforcement</strong> — numeric columns are verified as numeric; date
            columns as valid dates. Type mismatches are logged and rejected.
          </li>
          <li>
            <strong>Row count checks</strong> — datasets with zero rows or unexpectedly low row
            counts trigger warnings.
          </li>
          <li>
            <strong>Encoding safety</strong> — all files are read as UTF-8. Encoding errors are
            caught and reported rather than producing garbled output.
          </li>
        </ul>
      </section>

      <hr class="wl-rule" />

      <!-- 4. Limitations -->
      <section class="methodology-section" aria-labelledby="limitations-heading">
        <span class="wl-eyebrow">Caveats</span>
        <h2 id="limitations-heading" class="section-heading">Limitations</h2>
        <p class="section-body">
          No dataset is perfect. Users should be aware of the following limitations when
          interpreting the charts:
        </p>
        <ul class="limitations-list">
          <li>
            <strong>Survey sample sizes</strong> — the latest published round of the Wealth and
            Assets Survey (April 2020 to March 2022) reached about 15,100 households. Extreme wealth
            is underrepresented because the very wealthy are less likely to respond. The survey's
            accredited official statistics status was suspended in June 2025. Its response rate was
            66% in 2012 to 2014 and 43% in 2020 to 2022 (<a
              href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/debt/methodologies/wealthandassetssurveyqmi"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              >ONS survey guide, Tables 1 and 2</a
            >, accessed 2026-12-22).
          </li>
          <li>
            <strong>Pension errors in the household survey</strong> —
            {{ WAS_PENSION_CORRECTION }} They are the April 2020 to March 2022 figures behind the
            wealth calculator, the wealth scale, household wealth by tenth, the policy scenario
            explorer and the household questions, and the 2018 to 2020 figures by age (<a
              href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              >ONS notice on the wealth tables</a
            >, accessed 2026-12-25).
          </li>
          <li>
            <strong>Time lag</strong> — official statistics are published months or years after the
            period they cover. The most recent data point may be 1-3 years old.
          </li>
          <li>
            <strong>Wealth measurement difficulties</strong> — wealth held in trusts, offshore
            accounts, or complex structures may not appear in survey or administrative data.
          </li>
          <li>
            <strong>Self-reported data biases</strong> — household surveys rely on self-reporting.
            Respondents may underestimate or overestimate their assets and liabilities.
          </li>
          <li>
            <strong>Geographic coverage varies</strong> — some datasets cover Great Britain only
            (excluding Northern Ireland), others cover the full United Kingdom, and some are England
            and Wales only.
          </li>
          <li>
            <strong>Definitional differences</strong> — "wealth" is defined differently across
            sources (net financial wealth vs. total wealth including property and pensions).
          </li>
        </ul>
      </section>

      <hr class="wl-rule" />

      <!-- Why the scenario explorer has no results by nation. Working: docs/NATION_SPLIT.md -->
      <section class="methodology-section" aria-labelledby="nations-heading">
        <span class="wl-eyebrow">Policy scenario explorer</span>
        <h2 id="nations-heading" class="section-heading">Why there are no results by nation</h2>
        <p class="section-body">
          The <router-link to="/simulator" class="inline-link">scenario explorer</router-link> gives
          one figure for Great Britain. It gives none for England, Scotland or Wales, for two
          reasons.
        </p>
        <p class="section-body">
          <strong>The model does not know the nations apart.</strong> It draws 2,000 synthetic
          households from one wealth curve for all of Great Britain, then assigns each to a nation
          at random. Its totals miss the published ones, most of all for the smaller nations:
        </p>
        <div class="nation-table-wrap" tabindex="0" role="region" aria-labelledby="nation-caption">
          <table class="nation-table">
            <caption id="nation-caption">
              Total household wealth, April 2020 to March 2022, beside the model's total, and the
              number of synthetic households in the model
            </caption>
            <thead>
              <tr>
                <th scope="col">Nation</th>
                <th scope="col">ONS</th>
                <th scope="col">Model</th>
                <th scope="col">Gap</th>
                <th scope="col">In the model</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in NATION_GAPS" :key="row.nation">
                <th scope="row">{{ row.nation }}</th>
                <td>£{{ row.onsBn.toLocaleString("en-GB") }}bn</td>
                <td>£{{ row.modelBn.toLocaleString("en-GB") }}bn</td>
                <td>{{ nationGap(row.gap) }}</td>
                <td>{{ row.households.toLocaleString("en-GB") }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="section-body">
          Only households above £1 million pay the tax. In the model that is
          {{ NATION_GAPS[1].aboveMillion }} households in Scotland and
          {{ NATION_GAPS[2].aboveMillion }} in Wales, too few to say anything about either.
        </p>
        <p class="section-body">
          <strong>The figure that is needed is not published.</strong> A tax above £1 million
          depends on how many households have more than £1 million, and how much more. ONS publishes
          that share for Great Britain only (14%). For each nation it publishes the total and the
          points that split households into quarters. Many wealth curves fit all of those exactly.
          In the ones we tried, a 1% tax above £1 million raises from £0.7bn to £1.3bn in Wales and
          from £1.6bn to £2.6bn in Scotland, before any change in behaviour. Other curves could go
          further either way. More synthetic households would not settle which is right.
        </p>
        <p class="section-body">
          The survey interviewed 820 households in Wales and 1,229 in Scotland. ONS says a £1
          million estimate for Wales would need a special analysis (<a
            href="https://www.ons.gov.uk/aboutus/transparencyandgovernance/freedomofinformationfoi/householdwealthandchildrenunderfiveinwales"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-link"
            >ONS reply FOI-2026-3784</a
          >). Published figures:
          <a
            href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-link"
            >ONS Total Wealth in Great Britain, Tables 2.5, 2.7 and 2.8</a
          >, released 24 January 2025. Both accessed 2026-12-22.
        </p>
      </section>

      <hr class="wl-rule" />

      <!-- 5. Update Schedule -->
      <section class="methodology-section" aria-labelledby="schedule-heading">
        <span class="wl-eyebrow">Freshness</span>
        <h2 id="schedule-heading" class="section-heading">Update Schedule</h2>
        <p class="section-body">
          There is no fixed schedule. The data is fetched again each time a new version of the site
          is published. New data that fails its checks is not used: either the last good file stays
          or the new version is not published. For the tax chart and the output and pay chart, new
          figures are used only if they cover the same years and the main figures quoted on the page
          are unchanged.
        </p>
        <p class="section-body">The logs of each run are public in the repository's Actions tab.</p>
      </section>

      <hr class="wl-rule" />

      <!-- 6. Verification -->
      <section class="methodology-section" aria-labelledby="verification-heading">
        <span class="wl-eyebrow">Trust but verify</span>
        <h2 id="verification-heading" class="section-heading">Verification</h2>
        <p class="section-body">How to check our figures:</p>
        <ul class="verification-list">
          <li>
            <strong>Check the source data</strong> — every chart links to its source, so you can
            compare the numbers.
          </li>
          <li>
            <strong>Read the pipeline code</strong> — all data processing scripts are open source at
            <a
              href="https://github.com/Chris0Jeky/wealthlens-hq/tree/main/automation/data-pipelines"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-link"
              >github.com/Chris0Jeky/wealthlens-hq/automation/data-pipelines</a
            >.
          </li>
          <li>
            <strong>Download the processed data</strong> — the home-page cards and each chart's
            toolbar link to a CSV file. Compare our processed output against the raw source.
          </li>
          <li>
            <strong>Run it yourself</strong> — clone the repository and run the pipeline locally.
            The entire stack is reproducible with standard Python and Node.js tooling.
          </li>
        </ul>
      </section>

      <hr class="wl-rule" />

      <!-- 7. Privacy -->
      <section class="methodology-section" aria-labelledby="privacy-heading">
        <span class="wl-eyebrow">Your data</span>
        <h2 id="privacy-heading" class="section-heading">Privacy</h2>
        <p class="section-body">What the site does and does not record:</p>
        <ul class="privacy-list">
          <li>Figures you enter into a calculator stay in your browser.</li>
          <li>No cookies are used for tracking or advertising.</li>
          <li>
            While the site is in beta, daily counts of page views are on by default. Timings, error
            reports and page journeys depend on your region and your choice.
            <router-link to="/about" class="inline-link">The About page</router-link> says what each
            covers, how long it is kept and how to change it.
          </li>
          <li>
            All datasets contain only aggregate, publicly available statistics. No individual-level
            data is used.
          </li>
        </ul>
      </section>
    </article>
  </div>
</template>

<style scoped>
.methodology-page {
  max-width: var(--wl-max);
  margin: 0 auto;
}

/* --- Breadcrumb --- */
.crumb {
  padding: 18px 32px 0;
  font-family: var(--wl-mono);
  font-size: 11px;
  color: var(--wl-ink-muted);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.crumb__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.crumb__item {
  display: inline-flex;
  align-items: center;
}
.crumb__link {
  color: var(--wl-ink-muted);
  text-decoration: none;
}
.crumb__link:hover {
  color: var(--wl-red);
}
.crumb__link:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.crumb__sep {
  margin: 0 8px;
  color: var(--wl-rule-strong);
}
.crumb__current {
  color: var(--wl-ink);
}

/* --- Content --- */
.methodology-content {
  padding: 32px 32px 64px;
}

.methodology-header {
  margin-bottom: 32px;
}

.methodology-title {
  font-family: var(--wl-serif);
  font-size: clamp(36px, 5vw, 56px);
  line-height: 1;
  letter-spacing: -0.02em;
  font-weight: 600;
  color: var(--wl-ink);
  margin: 0 0 12px;
}

.methodology-subtitle {
  font-size: 17px;
  line-height: 1.6;
  color: var(--wl-ink-muted);
  max-width: 640px;
  margin: 0;
}

/* --- Sections --- */
.methodology-section {
  padding: 40px 0;
}

.section-heading {
  font-family: var(--wl-serif);
  font-size: clamp(24px, 3vw, 32px);
  line-height: 1.15;
  letter-spacing: -0.01em;
  font-weight: 600;
  color: var(--wl-ink);
  margin: 8px 0 16px;
}

.section-body {
  font-size: 16px;
  line-height: 1.7;
  color: var(--wl-ink-body);
  max-width: 720px;
  margin: 0 0 16px;
}

/* --- Nation table --- */
.nation-table-wrap {
  max-width: 720px;
  margin: 0 0 20px;
  overflow-x: auto;
}
.nation-table td {
  white-space: nowrap;
}
.nation-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  line-height: 1.4;
  color: var(--wl-ink-body);
}
.nation-table caption {
  padding: 0 0 8px;
  text-align: left;
  color: var(--wl-ink-muted);
}
.nation-table th,
.nation-table td {
  padding: 8px 0 8px 8px;
  border-bottom: 1px solid var(--wl-rule);
  text-align: right;
  vertical-align: bottom;
}
.nation-table th:first-child {
  padding-left: 0;
  text-align: left;
}

/* --- Pipeline steps --- */
.pipeline-steps {
  list-style: none;
  padding: 0;
  margin: 24px 0 0;
  counter-reset: step;
}

.pipeline-step {
  display: flex;
  gap: 16px;
  align-items: baseline;
  padding: 12px 0;
  border-bottom: 1px solid var(--wl-rule);
  counter-increment: step;
}

.pipeline-step::before {
  content: counter(step);
  font-family: var(--wl-mono);
  font-size: 13px;
  font-weight: 600;
  color: var(--wl-red);
  flex-shrink: 0;
  width: 24px;
  text-align: center;
}

.step-label {
  font-weight: 600;
  color: var(--wl-ink);
  min-width: 80px;
}

.step-desc {
  color: var(--wl-ink-body);
  line-height: 1.6;
}

/* --- Source cards --- */
.sources-grid {
  display: grid;
  gap: 16px;
  margin-top: 24px;
}

.source-card {
  background: var(--wl-card);
  border: 1px solid var(--wl-rule);
  border-radius: var(--wl-radius);
  padding: 20px 24px;
  box-shadow: var(--wl-shadow-sm);
}

.source-card__name {
  font-family: var(--wl-mono);
  font-size: 14px;
  font-weight: 600;
  color: var(--wl-ink);
  margin: 0 0 4px;
  letter-spacing: -0.01em;
}

.source-card__desc {
  font-size: 15px;
  color: var(--wl-ink-body);
  margin: 0 0 12px;
  line-height: 1.5;
}

.source-card__meta {
  margin: 0;
}

.source-card__row {
  display: flex;
  gap: 12px;
  padding: 4px 0;
  font-size: 13px;
  line-height: 1.5;
}

.source-card__row dt {
  font-weight: 600;
  color: var(--wl-ink-muted);
  min-width: 72px;
  flex-shrink: 0;
}

.source-card__row dd {
  margin: 0;
  color: var(--wl-ink-body);
  word-break: break-all;
}

.source-card__link {
  color: var(--wl-red);
  text-decoration: none;
  font-family: var(--wl-mono);
  font-size: 12px;
}
.source-card__link:hover {
  text-decoration: underline;
}
.source-card__link:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}
.source-card__date {
  font-family: var(--wl-mono);
  font-size: 12px;
  color: var(--wl-ink-muted);
}

/* --- Lists (quality, limitations, verification, privacy) --- */
.quality-list,
.limitations-list,
.verification-list,
.privacy-list {
  list-style: none;
  padding: 0;
  margin: 16px 0 0;
}

.quality-list li,
.limitations-list li,
.verification-list li,
.privacy-list li {
  position: relative;
  padding: 8px 0 8px 20px;
  line-height: 1.7;
  color: var(--wl-ink-body);
}

.quality-list li::before,
.limitations-list li::before,
.verification-list li::before,
.privacy-list li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 16px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--wl-red);
}

.quality-list li code {
  font-family: var(--wl-mono);
  font-size: 13px;
  background: var(--wl-paper-tint);
  padding: 1px 6px;
  border-radius: 2px;
}

.inline-link {
  color: var(--wl-red);
  text-decoration: none;
}
.inline-link:hover {
  text-decoration: underline;
}
.inline-link:focus-visible {
  outline: 2px solid var(--wl-red);
  outline-offset: 2px;
}

/* --- Responsive --- */
@media (max-width: 768px) {
  .crumb {
    padding-left: 16px;
    padding-right: 16px;
  }

  .methodology-content {
    padding: 24px 16px 48px;
  }

  .pipeline-step {
    flex-direction: column;
    gap: 4px;
  }

  .step-label {
    min-width: unset;
  }

  .source-card__row {
    flex-direction: column;
    gap: 2px;
  }

  .source-card__row dt {
    min-width: unset;
  }
}

@media (max-width: 480px) {
  .methodology-title {
    font-size: 28px;
  }

  .section-heading {
    font-size: 22px;
  }

  .methodology-section {
    padding: 28px 0;
  }

  .source-card {
    padding: 16px;
  }
}
</style>
