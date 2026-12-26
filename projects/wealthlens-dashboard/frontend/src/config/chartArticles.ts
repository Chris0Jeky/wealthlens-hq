/**
 * Chart article page configurations.
 *
 * Each entry defines the full broadsheet-style article layout for a
 * chart page: breadcrumb, headline, lede, metadata, stats, toolbar
 * settings, article body, methodology, and related charts.
 *
 * Extracted from ChartView.vue for maintainability and testability.
 */
import type { StatItem } from "@/components/StatStrip.vue"
import type { SeriesLegendItem } from "@/components/ChartToolbar.vue"
import type { RelatedChartItem } from "@/components/RelatedCharts.vue"
import { COLOR_TOP_10, COLOR_TOP_1 } from "@/config/chartColors"
import { WAS_PENSION_CORRECTION_SHORT } from "@/constants/wasCaveat"

/**
 * Full article configuration for a chart page. Charts without a full
 * config entry fall back to a simpler layout with just title + chart.
 */
export interface ChartConfig {
  /** Breadcrumb trail segments (last is the current page, not a link). */
  breadcrumb: { label: string; to?: string }[]
  /** Tag pills shown above the headline. */
  pills: { text: string; accent?: boolean }[]
  /** Headline text. Supports one <em> for italic red emphasis. */
  headline: string
  /** Italicised emphasis portion of headline (rendered in red). */
  headlineEmphasis?: string
  /** Lede paragraph (HTML allowed for <strong> tags). */
  lede: string
  /** Metadata card key-value pairs. */
  meta: { label: string; value: string; href?: string }[]
  /** Headline stats for the stat strip. */
  stats: StatItem[]
  /** Chart toolbar configuration. */
  toolbar: {
    title: string
    unit: string
    series: SeriesLegendItem[]
    ranges: string[]
    defaultRange: string
  }
  /** Source bar content. */
  source: {
    name: string
    url: string
    licence: string
    accessed: string
    chartId: string
    links?: { name: string; url: string }[]
  }
  /** Article body sections. */
  article: {
    sections: {
      heading: string
      headingEmphasis?: string
      paragraphs: string[]
    }[]
    pullQuote?: {
      text: string
    }
  }
  /** Methodology accordion content (HTML allowed). */
  methodology: string
  /** Related charts for the bottom grid. */
  related: RelatedChartItem[]
}

/** Simple fallback config for charts without full article content. */
export const simpleChartTitles: Record<string, string> = {
  "housing-affordability": "Housing Affordability — Price-to-Earnings Ratios by Region",
  "cgt-concentration": "Capital Gains Tax — Concentration by Size of Gain",
  "wealth-by-decile": "Total Household Wealth by Decile",
  "wage-stagnation": "Median Pay per Week — Nominal and in 2024 Prices, 2000 to 2025",
  "inheritance-tax": "Inheritance Tax — Share of Deaths That Led to a Tax Charge",
}

/**
 * Human-readable display title for a chart slug — the single helper the
 * front page and embed shell share, so listing copy cannot drift from the
 * article headlines.
 */
export function chartDisplayTitle(slug: string): string {
  const config = chartConfigs[slug]
  if (config) {
    return config.headlineEmphasis
      ? `${config.headline} ${config.headlineEmphasis}`
      : config.headline
  }
  return simpleChartTitles[slug] ?? slug
}

/**
 * Full chart configurations. Wealth-shares is the primary example,
 * matching the broadsheet design reference exactly.
 */
export const chartConfigs: Record<string, ChartConfig> = {
  "wealth-shares": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      /* Future pillar routes: link to pillar index when it exists */
      { label: "Wealth", to: "#" },
      { label: "Who owns wealth in the UK?" },
    ],
    pills: [
      { text: "Wealth", accent: true },
      { text: "Historical · 1820–2025" },
      { text: "United Kingdom" },
      /* Display date: human-readable format is intentional for UI pills */
      { text: "Updated 22 December 2026" },
    ],
    headline: "Who owns wealth in the UK?",
    headlineEmphasis: "The top tenth holds over half.",
    lede: "In every year this series has data for, from 1820 to 2025, the top 10% of adults held over <strong>half of net personal wealth</strong>. Their share was lowest in 1990 and 1991, at 51.6%, and was <strong>57.1%</strong> in 2025. In between it rose in some years and fell in others.",
    meta: [
      { label: "Source", value: "WID.world", href: "https://wid.world" },
      { label: "Series", value: "UK · Net personal wealth, adults (WID shweal992j)" },
      { label: "Coverage", value: "1820 — 2025" },
      /* Display date: human-readable format is intentional for the meta card */
      { label: "Updated", value: "22 December 2026" },
      { label: "Licence", value: "CC-BY 4.0" },
      /* 252 = the two plotted WID series (p90p100 + p99p100) × 126 years each
         in wealth-shares.json; guarded by the stat-card data-integrity test. */
      { label: "Data points", value: "252" },
      { label: "Chart ID", value: "WL-W-001" },
    ],
    /*
     * All four cards are grounded in the WID p90p100 / p99p100 series this page
     * actually plots (public/data/wealth-shares.json, values ×100). Verified
     * 2026-12-22: top 10% 2025 = 57.1%, top 1% 2025 = 21.2%, bottom 90% 2025 =
     * 42.9% (= 100 − 57.1), all-time low = 51.6% in 1990 and 1991. The previous "28%"
     * top-1% and "1980 = 50%" cards were not supported by this series.
     */
    stats: [
      {
        label: "The headline",
        value: "57",
        unit: "%",
        description: "Share of UK net personal wealth held by the top 10% of adults in 2025",
        headline: true,
      },
      {
        label: "Top 1% alone",
        value: "21",
        unit: "%",
        description: "The top 1% of adults held 21.2% of net personal wealth in 2025",
      },
      {
        label: "Bottom 90%",
        value: "43",
        unit: "%",
        description: "The other 90% of adults held 42.9% (100 minus 57.1)",
      },
      {
        label: "Lowest in series (1990 and 1991)",
        value: "52",
        unit: "%",
        description: "The lowest top 10% share in the 1820 to 2025 series, and still over half",
      },
    ],
    toolbar: {
      title: "Share of net personal wealth",
      unit: "%",
      series: [
        // Mirror the two lines WealthSharesChart.vue actually draws: it plots
        // only the WID p90p100 (top 10%) and p99p100 (top 1%) series, in the
        // shared COLOR_TOP_10 / COLOR_TOP_1 (imported from the same source of
        // truth as the chart, so they cannot drift apart). The stat cards also
        // cite the bottom 90% (a derived complement, 100 − top 10%), but that
        // is not a plotted line, so it must not appear as a legend dot.
        { label: "Top 10%", color: COLOR_TOP_10, bold: true },
        { label: "Top 1%", color: COLOR_TOP_1 },
      ],
      ranges: ["200y", "100y", "50y", "25y"],
      defaultRange: "200y",
    },
    source: {
      name: "World Inequality Database (wid.world)",
      url: "https://wid.world",
      licence: "CC-BY 4.0",
      accessed: "2026-12-22",
      chartId: "WL-W-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "The share of <em>net personal wealth</em> held by the top 10% and the top 1% of adults in the United Kingdom, from 1820 to 2025, in the World Inequality Database (WID) series shweal992j. WID counts adults, and splits the wealth of a couple equally between its two adults. Net personal wealth is what individuals own, financial and non-financial, minus their debts.",
          ],
        },
        {
          heading: "",
          paragraphs: [
            "In this series the top 10% held more than 89% of net personal wealth in every year with data up to 1949 (89.8% that year). Their share was 58.4% in 1980 and 51.6% in 1990 and 1991, the lowest value in the series. It was 57.1% in 2025. Between 1990 and 2025 it moved up and down: 54.0% in 1992, 52.6% in 1995, 55.8% in 2000, 54.6% in 2010, 56.6% in 2015. Before 1895 the file holds only three points (1820, 1850 and 1880), drawn as separate dots. There are no figures for 1915 to 1918 or 1942 to 1945, so the lines break there.",
          ],
        },
        {
          heading: "What the figures",
          headingEmphasis: "describe",
          paragraphs: [
            "The series measures how net personal wealth is divided among adults. It does not measure income, and it does not show what any share means for an individual household. Wealth is held as housing, pensions, savings and business assets, and its distribution differs from the distribution of income.",
          ],
        },
      ],
      pullQuote: {
        text: "In every year with data from 1820 to 2025, the top 10% of adults held more than <strong>51%</strong> of net personal wealth. The share was 51.6% in 1990 and 57.1% in 2025.",
      },
    },
    methodology: `
      <p>The data are from the World Inequality Database (WID.world), variable shweal992j: net personal wealth, equal-split adults, for the United Kingdom (WID country code GB), percentile groups p90p100 (top 10%) and p99p100 (top 1%). Downloaded from WID on 22 December 2026.</p>
      <p>WID's own notes for this series cite Alvaredo, Atkinson and Morelli (2016), "Top wealth shares in the UK over more than a century", and Blanchet and Martinez-Toledano (2021), distributional financial accounts, and describe the values for 1800 to 1979 as approximated. This page does not add method details beyond WID's notes.</p>
      <p>The unit is the adult, not the household: WID splits the wealth of a couple equally between its adults. Before 1895 the file holds only 1820, 1850 and 1880, drawn as separate dots. It has no figures for 1915 to 1918 or 1942 to 1945.</p>
      <p><strong>Known caveats:</strong> values for 1800 to 1979 are approximated, according to WID. The ONS Wealth and Assets Survey had its accredited official statistics status suspended in June 2025. This page has not traced which sources feed each period of the series beyond WID's own notes.</p>
    `,
    related: [
      {
        domain: "Wealth · Great Britain",
        title: "Total household wealth by decile",
        finding: `In April 2020 to March 2022 the wealthiest tenth of households held <b>£5.5tn</b> and the least wealthy tenth £13.9bn. ${WAS_PENSION_CORRECTION_SHORT}`,
        to: "/charts/wealth-by-decile",
        sparkType: "bar",
      },
      {
        domain: "Tax · UK",
        title: "Capital gains concentration by size of gain",
        finding:
          "In 2024-25, individuals with gains of <b>£2m or more</b> (1.5% of those with a CGT liability) accounted for <b>54.5%</b> of gains.",
        to: "/charts/cgt-concentration",
        sparkType: "bar",
      },
      {
        domain: "Housing · England and Wales",
        title: "House price to earnings ratio, 1997–2025",
        finding: "London's ratio peaked at <b>12.9×</b> in 2021 (10.6× in 2025).",
        to: "/charts/housing-affordability",
        sparkType: "line",
      },
    ],
  },

  /* ================================================================ */
  /* PRODUCTIVITY-PAY GAP                                              */
  /* ================================================================ */
  "productivity-pay": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Work & Pay", to: "#" },
      { label: "Output per hour and real pay since 2000" },
    ],
    pills: [
      { text: "Work & Pay", accent: true },
      { text: "Historical · 2000–2025" },
      { text: "United Kingdom" },
      { text: "Updated 22 December 2026" },
    ],
    headline: "Output per hour has risen faster than real pay",
    headlineEmphasis: "since 2000.",
    lede: "From 2000 to 2025, ONS output per hour rose by about <strong>34%</strong> and real average weekly earnings by about <strong>24%</strong>. Real earnings were ahead of output per hour until 2009; output per hour has been ahead in every year since 2010.",
    meta: [
      {
        label: "Source",
        value: "ONS output per hour (LZVB) and AWE (KAB9)",
        href: "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity",
      },
      {
        label: "Series",
        value: "Output per hour, UK (LZVB); real AWE, Great Britain (KAB9 / CPIH L522)",
      },
      { label: "Coverage", value: "2000 — 2025" },
      { label: "Updated", value: "22 December 2026" },
      { label: "Licence", value: "OGL v3.0" },
      { label: "Base year", value: "2000 = 100" },
      { label: "Chart ID", value: "WL-P-001" },
    ],
    stats: [
      {
        label: "Output per hour (2025)",
        value: "134",
        unit: "",
        description: "ONS LZVB output-per-hour index in 2025 (2000 = 100)",
        headline: true,
      },
      {
        label: "Real earnings (2025)",
        value: "124",
        unit: "",
        description: "Average weekly earnings deflated by CPIH, 2025 (2000 = 100); our calculation",
      },
      {
        label: "Difference in 2025",
        value: "10.6",
        unit: "points",
        description: "Output-per-hour index minus real-earnings index, both 2000 = 100",
      },
      {
        label: "2018 against 2008",
        value: "-2.6",
        unit: "%",
        description:
          "Real average weekly earnings in 2018 compared with 2008; in 2025 they were about 5% above 2008",
      },
    ],
    toolbar: {
      title: "Output per hour vs real average weekly earnings (index, 2000 = 100)",
      unit: "",
      series: [
        { label: "Output per hour", color: "#1a56db", bold: true },
        { label: "Real earnings", color: "var(--wl-red)" },
      ],
      ranges: ["50y", "25y", "10y"],
      defaultRange: "50y",
    },
    source: {
      name: "ONS output per hour (LZVB) & ONS AWE (KAB9) deflated by CPIH (L522)",
      url: "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/labourproductivity/timeseries/lzvb/prdy",
      licence: "OGL v3.0",
      accessed: "2026-12-22",
      chartId: "WL-P-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "Two indices, both set to 100 in 2000, the first full year of the ONS average weekly earnings series (KAB9): <em>output per hour worked</em> for the whole economy (LZVB) and <em>average weekly earnings deflated by CPIH</em> (KAB9 divided by L522). The deflation and the rebasing are our calculation, not an ONS series. The chart shows how the two indices moved; it does not show why, or where any difference went.",
          ],
        },
        {
          heading: "",
          paragraphs: [
            "Real average weekly earnings were above output per hour in every year from 2001 to 2009. The two were almost level in 2010 (115.6 for earnings, 115.9 for output per hour). Output per hour has been higher in every year since, by 8.6% in 2025. Real average weekly earnings in 2018 were 2.6% below 2008, and in 2025 they were about 5% above 2008. Output per hour jumps to 136.8 in 2020 before falling back; ONS publishes the same jump (104.1 on its own scale, where 2024 is 100).",
          ],
        },
        {
          heading: "How to read",
          headingEmphasis: "it",
          paragraphs: [
            "The two measures cover different things. Average weekly earnings count employees in Great Britain only, while output per hour covers the whole UK economy, and changes in hours worked, the mix of jobs and non-wage pay such as pensions affect each differently. The chart therefore cannot show how output was shared between wages, profits and other income.",
          ],
        },
      ],
      pullQuote: {
        text: "Between 2000 and 2025, ONS output per hour rose by about <strong>34%</strong> and real average weekly earnings by about <strong>24%</strong>.",
      },
    },
    methodology: `
      <p>The productivity series is ONS output per hour worked for the whole economy (series LZVB, index 2024 = 100), seasonally adjusted, annual, rebased to 2000 = 100.</p>
      <p>The pay series is ONS Average Weekly Earnings, whole economy, seasonally adjusted total pay excluding arrears (series KAB9, pounds, annual), divided by the ONS CPIH all-items index (series L522, 2015 = 100, annual), then rebased to 2000 = 100. KAB9 starts in 2000, so 2000 is the base year.</p>
      <ul>
        <li>The deflation and rebasing are WealthLens calculations, not ONS-published series.</li>
        <li>The gap percentage is calculated as: (productivity_index - pay_index) / pay_index × 100, so it is the productivity index relative to the pay index, not a difference in percentage points.</li>
        <li>The values are the ONS annual figures read on 22 December 2026 (LZVB released 17 November 2026, KAB9 15 December 2026, L522 16 December 2026) and committed as the pipeline's official extract. If ONS revises them, this page keeps these values until its text is updated too.</li>
      </ul>
      <p><strong>Known caveats:</strong> AWE covers employees in Great Britain only (not the self-employed, and not Northern Ireland); CPIH vs CPI choice affects the deflator; composition effects (changing mix of part-time/full-time, sectors) can shift AWE independently of individual pay growth.</p>
    `,
    related: [
      {
        domain: "Income · UK",
        title: "Gross Disposable Household Income by region",
        finding:
          "In 2024, GDHI per head ranged from <b>£16,786</b> (Leicester) to <b>£84,292</b> (Westminster and City of London).",
        to: "/charts/gdhi-by-region",
        sparkType: "bar",
      },
      {
        domain: "Tax · UK",
        title: "Receipts from five UK taxes",
        finding:
          "In 2025-26, Income Tax and NICs were <b>91.7%</b> of receipts from five selected taxes.",
        to: "/charts/tax-composition",
        sparkType: "bar",
      },
      {
        domain: "Wealth · UK",
        title: "Who owns wealth in the UK?",
        finding: "The top 10% of adults hold <b>57%</b> of net personal wealth (WID, 2025).",
        to: "/charts/wealth-shares",
        sparkType: "line",
      },
    ],
  },

  /* ================================================================ */
  /* GDHI BY REGION                                                    */
  /* ================================================================ */
  "gdhi-by-region": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Income", to: "#" },
      { label: "Income per head across the UK" },
    ],
    pills: [
      { text: "Income", accent: true },
      { text: "Regional · 2024" },
      { text: "United Kingdom" },
      { text: "Updated 22 December 2026" },
    ],
    headline: "Income per head",
    headlineEmphasis: "varies about fivefold across the UK.",
    lede: "In 2024, gross disposable household income was <strong>£84,292</strong> per head in Westminster and City of London, the highest area, and £16,786 in Leicester, the lowest. The UK figure was £25,965.",
    meta: [
      {
        label: "Source",
        value: "ONS Regional GDHI",
        href: "https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome",
      },
      { label: "Series", value: "UK · GDHI per head, current prices" },
      { label: "Coverage", value: "2024 (1997 to 2024 edition)" },
      { label: "Updated", value: "22 December 2026" },
      { label: "Licence", value: "OGL v3.0" },
      { label: "Areas shown", value: "22 and the UK" },
      { label: "Chart ID", value: "WL-I-001" },
    ],
    stats: [
      {
        label: "Highest (Westminster and City of London)",
        value: "84,292",
        unit: "£",
        description: "Income per head after taxes and benefits, 2024",
        headline: true,
      },
      {
        label: "UK average",
        value: "25,965",
        unit: "£",
        description: "National GDHI per head in 2024",
      },
      {
        label: "Lowest (Leicester)",
        value: "16,786",
        unit: "£",
        description: "The lowest of the 182 local (ITL3) areas",
      },
      {
        label: "Ratio (top / bottom)",
        value: "5.0",
        unit: "×",
        description: "£84,292 divided by £16,786, rounded",
      },
    ],
    toolbar: {
      title: "GDHI per head by region, 2024",
      unit: "£",
      series: [
        { label: "Above UK average", color: "#1a56db", bold: true },
        { label: "Below UK average", color: "#6b7280" },
      ],
      ranges: ["All"],
      defaultRange: "All",
    },
    source: {
      name: "ONS Regional Gross Disposable Household Income",
      url: "https://www.ons.gov.uk/economy/regionalaccounts/grossdisposablehouseholdincome/datasets/regionalgrossdisposablehouseholdincomegdhi",
      licence: "OGL v3.0",
      accessed: "2026-12-22",
      chartId: "WL-I-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "Gross disposable household income (GDHI) per head: the money households have for spending or saving after taxes such as income tax and National Insurance and after benefits, divided by everyone who lives there. The bars are the 12 nations and regions of the UK, plus the five highest and five lowest of the 182 local areas ONS publishes.",
          ],
        },
        {
          heading: "",
          paragraphs: [
            "The five highest local areas are all in London. The five lowest are Kingston upon Hull, Blackburn with Darwen, Nottingham, Sandwell and Leicester. London is the only region above £30,000 per head; the North East is the lowest region at £20,562.",
          ],
        },
        {
          heading: "Why it",
          headingEmphasis: "matters",
          paragraphs: [
            "Averages for whole regions hide the spread inside them, so both are shown. Income per head is not wealth, and it does not say what living costs are: housing costs differ widely between the areas at the top and the bottom.",
          ],
        },
      ],
      pullQuote: {
        text: "The highest area had about <strong>five times</strong> the income per head of the lowest in 2024. These are averages per resident, not per household.",
      },
    },
    methodology: `
      <p>ONS builds GDHI from the income households receive (wages, self-employment, property, benefits), less the taxes and social contributions they pay. It includes imputed rent: the value to owners of living in their own home. The per-head figure divides by all residents.</p>
      <ul>
        <li>Figures are from Table 3 of the ONS workbook (1997 to 2024 edition). ITL1 areas are nations and regions; ITL3 areas are single or grouped local authorities, so Westminster is published together with the City of London.</li>
        <li>Values are at current prices (not inflation-adjusted).</li>
        <li>The UK average is the reference line, not a bar.</li>
        <li>The latest year is provisional and ONS revises it. For example, the UK figure for 2023 went from £24,836 to £24,451.</li>
        <li>If the ONS file cannot be downloaded, the site keeps these same published 2024 values.</li>
      </ul>
      <p><strong>What it does not say:</strong> the figure divides by <em>all</em> residents, including children and retired people, so it is not a wage. It is an average, so a few very high incomes raise it.</p>
    `,
    related: [
      {
        domain: "Work & Pay · UK",
        title: "Output per hour and real pay since 2000",
        finding:
          "In 2025, real earnings were <b>10.6 index points</b> below output per hour (2000 = 100).",
        to: "/charts/productivity-pay",
        sparkType: "line",
      },
      {
        domain: "Poverty · UK",
        title: "Child poverty by UK region",
        finding: "Compare official regional child poverty estimates after housing costs.",
        to: "/charts/child-poverty",
        sparkType: "bar",
      },
      {
        domain: "Housing · England and Wales",
        title: "House price to earnings ratio by region",
        finding: "London's ratio peaked at <b>12.9×</b> in 2021 (10.6× in 2025).",
        to: "/charts/housing-affordability",
        sparkType: "line",
      },
    ],
  },

  /* ================================================================ */
  /* TAX COMPOSITION                                                   */
  /* ================================================================ */
  "tax-composition": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Tax", to: "#" },
      { label: "Cash receipts from five taxes" },
    ],
    pills: [
      { text: "Tax", accent: true },
      { text: "Annual · 2018-19 to 2025-26" },
      { text: "United Kingdom" },
      { text: "Accessed 22 December 2026" },
    ],
    headline: "Income tax and NICs were",
    headlineEmphasis: "92% of five taxes' receipts.",
    lede: "In 2025-26 HMRC recorded <strong>£527.8bn</strong> of cash receipts from Income Tax and National Insurance contributions (NICs), and <strong>£47.9bn</strong> from Capital Gains Tax (CGT), Inheritance Tax (IHT) and Stamp Duty Land Tax (SDLT). Of the five taxes shown, that is <strong>91.7%</strong> and <strong>8.3%</strong>. The five taxes are not all UK tax: VAT, corporation tax and others are left out.",
    meta: [
      {
        label: "Source",
        value: "HMRC tax receipts and NIC statistics, NS_Table.ods",
        href: "https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk",
      },
      { label: "Series", value: "UK · Income Tax, NICs, CGT, IHT, SDLT (cash receipts)" },
      { label: "Coverage", value: "2018-19 to 2025-26" },
      { label: "Accessed", value: "22 Dec 2026" },
      { label: "Licence", value: "OGL v3.0" },
      { label: "Data points", value: "40" },
      { label: "Chart ID", value: "WL-T-001" },
    ],
    stats: [
      {
        label: "Work taxes (2025-26)",
        value: "91.7",
        unit: "%",
        description: "Income Tax (£326.9bn) + NICs (£200.8bn) share of the five taxes shown",
        headline: true,
      },
      {
        label: "Wealth taxes (2025-26)",
        value: "8.3",
        unit: "%",
        description: "CGT (£24.3bn) + IHT (£8.5bn) + SDLT (£15.2bn) = £47.9bn",
      },
      {
        label: "Income Tax alone",
        value: "326.9",
        unit: "£bn",
        description: "Cash receipts in 2025-26, before personal tax credits",
      },
      {
        label: "CGT receipts",
        value: "24.3",
        unit: "£bn",
        description: "Cash receipts in 2025-26; 2024-25 was £13.7bn",
      },
    ],
    toolbar: {
      title: "Cash receipts from five UK taxes",
      unit: "£bn",
      series: [
        { label: "Income Tax", color: "#1a56db", bold: true },
        { label: "NICs", color: "#047857" },
        { label: "CGT", color: "var(--wl-red)" },
        { label: "IHT", color: "#7c3aed" },
        { label: "SDLT", color: "#b45309" },
      ],
      ranges: ["All"],
      defaultRange: "All",
    },
    source: {
      name: "HMRC Tax and NIC Receipts for the UK",
      url: "https://www.gov.uk/government/statistics/hmrc-tax-and-nics-receipts-for-the-uk",
      licence: "OGL v3.0",
      accessed: "2026-12-22",
      chartId: "WL-T-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "A stacked bar chart of five UK taxes, as HMRC records their cash receipts: <em>Income Tax</em> and <em>National Insurance Contributions</em> (grouped here as taxes on work) and <em>Capital Gains Tax</em>, <em>Inheritance Tax</em> and <em>Stamp Duty Land Tax</em> (grouped here as taxes on wealth and property transactions). The grouping is ours.",
          ],
        },
        {
          heading: "",
          paragraphs: [
            "In 2025-26, Income Tax and NICs raised £527.8bn and CGT, IHT and SDLT raised £47.9bn, about 11 times less. In 2023-24 the same two groups raised £454.4bn and £33.6bn, about 14 times less. CGT receipts moved most in proportion: £14.5bn in 2023-24, £13.7bn in 2024-25 and £24.3bn in 2025-26.",
          ],
        },
        {
          heading: "What the figures",
          headingEmphasis: "cover",
          paragraphs: [
            "The five taxes are a selection. VAT, corporation tax, council tax and others are not included, and NICs fund contributory benefits such as the state pension. SDLT excludes the parts devolved to Scotland and Wales, so it covers England and Northern Ireland only. Figures from April 2026 are provisional.",
          ],
        },
      ],
      pullQuote: {
        text: "In 2025-26, <strong>91.7%</strong> of receipts from these five taxes came from Income Tax and NICs and <strong>8.3%</strong> from CGT, IHT and SDLT.",
      },
    },
    methodology: `
      <p>Figures are HMRC's published cash receipts for each tax year, from the "Tax receipts and National Insurance contributions" statistics, table NS_Table.ods (sheet Receipts_Annually), release of 20 November 2026, accessed 22 December 2026. Amounts are published in £ million and shown here in £ billion. Data from April 2026 is provisional.</p>
      <ul>
        <li><strong>Income Tax:</strong> cash receipts, before personal tax credits.</li>
        <li><strong>NICs:</strong> National Insurance contributions, employee and employer.</li>
        <li><strong>CGT:</strong> Capital Gains Tax.</li>
        <li><strong>IHT:</strong> Inheritance Tax, excluding non-cash elements.</li>
        <li><strong>SDLT:</strong> Stamp Duty Land Tax. The parts devolved to Scotland (from April 2015) and Wales (from April 2018) are excluded, so it covers England and Northern Ireland.</li>
      </ul>
      <p>The "work_pct" and "wealth_pct" columns are each group's share of the five-tax total, not of all UK tax. VAT, corporation tax, council tax and other receipts are excluded. The grouping into work and wealth taxes is ours, not HMRC's.</p>
      <p><strong>Known caveats:</strong> cash receipts are not tax liabilities for a year. NICs partly fund contributory benefits. Some other taxes, such as council tax, also fall on property. The 92/8 split refers only to the five taxes shown here.</p>
    `,
    related: [
      {
        domain: "Tax · UK",
        title: "Capital gains concentration by size of gain",
        finding:
          "In 2024-25, individuals with gains of <b>£2m or more</b> (1.5% of those with a CGT liability) accounted for <b>54.5%</b> of gains.",
        to: "/charts/cgt-concentration",
        sparkType: "bar",
      },
      {
        domain: "Wealth · UK",
        title: "Who owns wealth in the UK?",
        finding: "The top 10% of adults hold <b>57%</b> of net personal wealth (WID, 2025).",
        to: "/charts/wealth-shares",
        sparkType: "line",
      },
      {
        domain: "Income · UK",
        title: "Gross Disposable Household Income by region",
        finding: "In 2024, GDHI per head ranged from <b>£16,786</b> to <b>£84,292</b>.",
        to: "/charts/gdhi-by-region",
        sparkType: "bar",
      },
    ],
  },

  /* ================================================================ */
  /* BANK OF ENGLAND RATES                                             */
  /* ================================================================ */
  "boe-rates": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Economy", to: "#" },
      { label: "The cost of borrowing: interest rate history" },
    ],
    pills: [
      { text: "Economy", accent: true },
      { text: "Monthly observations since 2000" },
      { text: "United Kingdom" },
      { text: `Accessed ${__WL_BOE_SNAPSHOT__.accessed}` },
    ],
    headline: "The cost of borrowing:",
    headlineEmphasis: "monthly Bank Rate and inflation.",
    lede: "The monthly average of official Bank Rate went from <strong>6% through most of 2000</strong> to a historic low of <strong>0.1% from April 2020 to November 2021</strong>, then climbed to <strong>5.25% from September 2023</strong>. CPI inflation (ONS annual rate) peaked at <strong>11.1% in October 2022</strong>.",
    meta: [
      {
        label: "Bank Rate source",
        value: "BoE IUMABEDR, monthly average of official Bank Rate",
        href: "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUMABEDR&CSVF=TN&UsingCodes=Y&VFD=N&Datefrom=01%2FJan%2F2000&Dateto=01%2FDec%2F2099&VPD=Y",
      },
      {
        label: "CPI source",
        value: "ONS D7G7 (MM23), CPI annual rate",
        href: "https://www.ons.gov.uk/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7g7/mm23",
      },
      { label: "Coverage", value: `${__WL_BOE_SNAPSHOT__.first} to ${__WL_BOE_SNAPSHOT__.last}` },
      { label: "Accessed", value: __WL_BOE_SNAPSHOT__.accessed },
      { label: "Licence", value: "Bank of England terms / ONS OGL v3.0" },
      { label: "Source cadence", value: "Monthly" },
      { label: "Chart ID", value: "WL-E-001" },
    ],
    // Figures below are derived from public/data/boe-rates.json; the provenance spec checks parity.
    stats: [
      {
        label: "Peak Bank Rate (Sep 2023 to Jul 2024)",
        value: "5.25",
        unit: "%",
        description: "Monthly average of official Bank Rate at its 2023-24 peak (BoE IUMABEDR)",
        headline: true,
      },
      {
        label: "Low (Apr 2020 to Nov 2021)",
        value: "0.1",
        unit: "%",
        description: "Lowest monthly-average Bank Rate in the plotted series (BoE IUMABEDR)",
      },
      {
        label: "Peak CPI (October 2022)",
        value: "11.1",
        unit: "%",
        description: "Highest CPI annual rate in the plotted series (ONS D7G7, MM23)",
      },
      {
        label: `Latest Bank Rate (${__WL_BOE_SNAPSHOT__.lastMonth})`,
        value: __WL_BOE_SNAPSHOT__.latestRate,
        unit: "%",
        description: "Monthly average of official Bank Rate (BoE IUMABEDR)",
      },
    ],
    toolbar: {
      title: "Monthly-average Bank Rate vs CPI annual inflation",
      unit: "%",
      series: [
        { label: "Monthly-average Bank Rate", color: "#1a56db", bold: true },
        { label: "CPI annual inflation", color: "var(--wl-red)" },
      ],
      ranges: ["All", "10y", "5y"],
      defaultRange: "All",
    },
    source: {
      name: "Bank of England IUMABEDR / ONS D7G7 (MM23)",
      url: "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUMABEDR&CSVF=TN&UsingCodes=Y&VFD=N&Datefrom=01%2FJan%2F2000&Dateto=01%2FDec%2F2099&VPD=Y",
      links: [
        {
          name: "Bank of England IUMABEDR",
          url: "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&SeriesCodes=IUMABEDR&CSVF=TN&UsingCodes=Y&VFD=N&Datefrom=01%2FJan%2F2000&Dateto=01%2FDec%2F2099&VPD=Y",
        },
        {
          name: "ONS D7G7",
          url: "https://www.ons.gov.uk/generator?format=csv&uri=/economy/inflationandpriceindices/timeseries/d7g7/mm23",
        },
      ],
      licence: "Bank of England terms / ONS OGL v3.0",
      accessed: __WL_BOE_SNAPSHOT__.accessed,
      chartId: "WL-E-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "The monthly average of official Bank Rate (BoE IUMABEDR) and the CPI annual inflation rate (ONS D7G7, MM23) are joined by calendar month. The Bank Rate series averages the official rate during each month; it does not show the policy setting on an individual decision date.",
          ],
        },
        {
          heading: "Why it",
          headingEmphasis: "matters",
          paragraphs: [
            "Bank Rate influences mortgage and savings rates, while CPI measures changes in consumer prices. Comparing the series helps explain the pressures on borrowers and savers. Commercial borrowing rates also include lender margins, so the chart does not estimate an individual household's mortgage payments.",
          ],
        },
      ],
      pullQuote: {
        text: "Monthly averages describe the rate across a whole month. A policy decision within that month can produce a different setting from the average plotted here.",
      },
    },
    methodology: `
      <p>Bank Rate is the <a href="https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&amp;SeriesCodes=IUMABEDR&amp;CSVF=TN&amp;UsingCodes=Y&amp;VFD=N&amp;Datefrom=01%2FJan%2F2000&amp;Dateto=01%2FDec%2F2099&amp;VPD=Y">BoE IUMABEDR monthly average of official Bank Rate</a>, not seasonally adjusted. CPI is the <a href="https://www.ons.gov.uk/generator?format=csv&amp;uri=/economy/inflationandpriceindices/timeseries/d7g7/mm23">ONS D7G7 (MM23) CPI annual rate</a>. Both sources accessed ${__WL_BOE_SNAPSHOT__.accessed}.</p>
      <ul>
        <li>BoE month-end dates label monthly averages. The chart labels the same calendar month at its start; it does not plot individual MPC decisions.</li>
        <li>CPI is the annual percentage change in consumer prices, not CPIH.</li>
        <li>Only months covered by both official sources from January 2000 onwards are published, without filling or interpolating missing observations.</li>
      </ul>
      <p><strong>Known caveats:</strong> CPI excludes mortgage interest payments. Bank Rate is not the rate individual borrowers pay; commercial rates include a margin.</p>
    `,
    related: [
      {
        domain: "Housing · England and Wales",
        title: "House price to earnings ratio, 1997–2025",
        finding: "London's ratio peaked at <b>12.9×</b> in 2021 (10.6× in 2025).",
        to: "/charts/housing-affordability",
        sparkType: "line",
      },
      {
        domain: "Work & Pay · UK",
        title: "Output per hour and real pay since 2000",
        finding: "Real average weekly earnings in 2018 were <b>2.6%</b> below 2008.",
        to: "/charts/productivity-pay",
        sparkType: "line",
      },
      {
        domain: "Income · UK",
        title: "Gross Disposable Household Income by region",
        finding: "In 2024, GDHI per head ranged from <b>£16,786</b> to <b>£84,292</b>.",
        to: "/charts/gdhi-by-region",
        sparkType: "bar",
      },
    ],
  },

  /* ================================================================ */
  /* CHILD POVERTY                                                     */
  /* ================================================================ */
  "child-poverty": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Poverty", to: "#" },
      { label: "Child poverty by UK region" },
    ],
    pills: [
      { text: "Poverty", accent: true },
      { text: "Regional · 2022/23 to 2024/25" },
      { text: "United Kingdom" },
      { text: "Three-year average" },
    ],
    headline: "Child poverty varies",
    headlineEmphasis: "across UK regions.",
    lede: "Official survey estimates of relative low income after housing costs, averaged over 2022/23 to 2024/25. The rate was highest in London, at <strong>38%</strong> of children, and lowest in Northern Ireland, at <strong>19%</strong>. For the UK it was <strong>28%</strong>.",
    meta: [
      {
        label: "Source",
        value: "DWP Households Below Average Income",
        href: "https://www.gov.uk/government/statistics/households-below-average-income-for-financial-years-ending-1995-to-2025",
      },
      { label: "Tables", value: "4.16ts (rates), 4.17ts (counts)" },
      { label: "Coverage", value: "2022/23 to 2024/25, three-year average" },
      { label: "Accessed", value: "2026-12-22" },
      { label: "Licence", value: "OGL v3.0" },
      { label: "Measure", value: "Relative low income after housing costs" },
      { label: "Chart ID", value: "WL-PV-001" },
    ],
    stats: [],
    toolbar: {
      title: "Child poverty rate by UK region after housing costs",
      unit: "%",
      series: [
        { label: "Above UK average", color: "#b91c1c", bold: true },
        { label: "At or below UK average", color: "#1a56db" },
      ],
      ranges: ["All"],
      defaultRange: "All",
    },
    source: {
      name: "DWP HBAI, tables 4.16ts and 4.17ts, 2022/23 to 2024/25 (three-year average)",
      url: "https://www.gov.uk/government/statistics/households-below-average-income-for-financial-years-ending-1995-to-2025",
      licence: "OGL v3.0",
      accessed: "2026-12-22",
      chartId: "WL-PV-001",
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "The percentage of dependent children living in households below 60% of contemporary median equivalised disposable household income after housing costs (AHC). The chart covers the nine English regions and Wales, Scotland and Northern Ireland. All regional figures and the UK reference cover the same three-year period.",
          ],
        },
        {
          heading: "How to interpret the estimates",
          paragraphs: [
            "Regional rates move a lot between periods. In this release, London was 33% for 2021/22 to 2023/24 and 38% for the period shown here. The West Midlands went from 36% to 32%.",
            "HBAI uses the Family Resources Survey. Regional estimates are averaged across years to reduce sampling variability. Rates are published as whole percentages; counts are rounded to the nearest hundred thousand. Independently rounded regional counts may not sum to the UK total. Differences between regions are subject to sampling uncertainty.",
          ],
        },
        {
          heading: "Why DWP revised its rates",
          paragraphs: [
            "In its March 2026 release DWP began using benefit records in place of survey answers for the main benefits, from 2021/22 onwards, and made smaller updates. For 2021/22 to 2023/24, the UK rate was 30% in the release before and is 28% in this one. DWP says income data up to 2020/21 and from 2021/22 are not comparable, and that the uncertainty from the change is greatest below UK level.",
          ],
        },
      ],
    },
    methodology: `
      <p>Source: DWP Households Below Average Income, FYE 1995 to FYE 2025 release (26 March 2026), tables 4.16ts and 4.17ts, accessed 2026-12-22. The page stays on this release until it is updated by hand.</p>
      <ul>
        <li><strong>Measure:</strong> Below 60% of contemporary median equivalised disposable household income after housing costs.</li>
        <li><strong>Period:</strong> 2022/23 to 2024/25, three-year average for both regional observations and the UK reference.</li>
        <li><strong>Children:</strong> Under 16, or aged 16 to 19, unmarried and in full-time non-advanced education.</li>
        <li><strong>Precision:</strong> Published whole percentages and counts rounded to the nearest hundred thousand. Counts are read from the official table, never inferred from rounded rates.</li>
      </ul>
      <p>Until October 2026 this page showed hard-coded fallback data with unverified provenance. Its citation to the 2014 to 2023 Children in Low Income Families release could not substantiate an AHC measure: that release covers before housing costs. The replacement HBAI figures use a different source and period.</p>
    `,
    related: [
      {
        domain: "Income · UK",
        title: "Gross Disposable Household Income by region",
        finding: "In 2024, GDHI per head was <b>£16,786</b> in Leicester, the lowest area.",
        to: "/charts/gdhi-by-region",
        sparkType: "bar",
      },
      {
        domain: "Wealth · Great Britain",
        title: "Total household wealth by decile",
        finding: `In April 2020 to March 2022 the least wealthy tenth held <b>£13.9bn</b>, 0.1% of the total. ${WAS_PENSION_CORRECTION_SHORT}`,
        to: "/charts/wealth-by-decile",
        sparkType: "bar",
      },
      {
        domain: "Wealth · UK",
        title: "Who owns wealth in the UK?",
        finding: "The top 10% of adults hold <b>57%</b> of net personal wealth (WID, 2025).",
        to: "/charts/wealth-shares",
        sparkType: "line",
      },
    ],
  },

  /* ================================================================ */
  /* WEALTH BY AGE                                                     */
  /* ================================================================ */
  /* Figures: public/data/wealth-by-age.json (guarded by officialChartText.test.ts). */
  "wealth-by-age": {
    breadcrumb: [
      { label: "Home", to: "/" },
      { label: "The data", to: "/" },
      { label: "Wealth", to: "#" },
      { label: "The same age, twelve years on" },
    ],
    pills: [
      { text: "Wealth", accent: true },
      { text: "2006 to 2008 and 2018 to 2020" },
      { text: "Great Britain" },
      { text: "Households" },
    ],
    headline: "The same age,",
    headlineEmphasis: "twelve years on.",
    lede: "In April 2018 to March 2020 the middle household headed by someone aged 25 to 34 had <strong>£76,800</strong>. In July 2006 to June 2008, at the same age and in the same prices, it had £78,300, a gap that may be chance. For ages 55 to 64 the figure went from £506,600 to <strong>£556,100</strong>.",
    meta: [
      {
        label: "Source",
        value: "ONS Wealth and Assets Survey",
        href: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020",
      },
      { label: "Periods", value: "July 2006 to June 2008, April 2018 to March 2020" },
      { label: "Prices", value: "April 2018 to March 2020 (CPIH)" },
      { label: "Measure", value: "Median total household wealth, net of debts" },
      { label: "Unit", value: "Households, by age of the household head" },
      { label: "Accessed", value: "2026-12-23" },
      { label: "Licence", value: "OGL v3.0" },
      { label: "Chart ID", value: "WL-W-002" },
    ],
    stats: [
      {
        label: "Aged 25 to 34",
        value: "£76,800",
        description: "2018 to 2020. At the same age in 2006 to 2008 it was £78,300.",
        headline: true,
      },
      {
        label: "Aged 35 to 44",
        value: "£198,100",
        description: "2018 to 2020. At the same age in 2006 to 2008 it was £208,200.",
      },
      {
        label: "Aged 55 to 64",
        value: "£556,100",
        description: "2018 to 2020. At the same age in 2006 to 2008 it was £506,600.",
      },
      {
        label: "65 and over",
        value: "£467,700",
        description: "2018 to 2020. At the same age in 2006 to 2008 it was at most £386,000.",
      },
    ],
    toolbar: {
      title: "Median household wealth by age of the household head",
      unit: "£",
      series: [
        { label: "July 2006 to June 2008", color: "var(--wl-ink-muted)" },
        { label: "April 2018 to March 2020", color: "var(--wl-red)", bold: true },
      ],
      ranges: ["All"],
      defaultRange: "All",
    },
    source: {
      name: "ONS Wealth and Assets Survey, ad hoc tables 006054 and 14240, with Table 2.15 deflators",
      url: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020",
      licence: "OGL v3.0",
      accessed: "2026-12-23",
      chartId: "WL-W-002",
      links: [
        {
          name: "ONS ad hoc 006054 (2006 to 2008)",
          url: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/006054breakdownoftotalwealthbyagebandjuly2006tojune2014",
        },
        {
          name: "ONS ad hoc 14240 (2018 to 2020)",
          url: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/adhocs/14240meanandmedianwealthbycomponentandageofhouseholdreferencepersonhrpgreatbritainapril2018tomarch2020",
        },
        {
          name: "ONS Table 2.15 (price deflators)",
          url: "https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/datasets/totalwealthwealthingreatbritain",
        },
      ],
    },
    article: {
      sections: [
        {
          heading: "What this chart shows",
          paragraphs: [
            "It asks whether a household headed by someone of a given age had more in 2018 to 2020 than a household headed by someone of that same age in 2006 to 2008. The figure for each group is the median: the household in the middle, with half above it and half below. Across all ages the middle household went from £252,900 to £302,500.",
            "Wealth here means property less mortgages, private pensions, savings and other financial wealth less debts, and belongings. Both periods are in April 2018 to March 2020 prices. Putting the 2006 to 2008 figures into those prices is our arithmetic on ONS figures.",
            '"Aged" means the age of the household reference person: the person with the highest income among joint householders, or the older one if their incomes are equal. Young adults who live with their parents are usually counted in that household, under the age of a parent.',
          ],
        },
        {
          heading: "What it",
          headingEmphasis: "does not show",
          paragraphs: [
            "It compares people of the same age in two periods. It does not follow the same households over time.",
            "ONS did not value pensions the same way in both periods. For pensions that promise a set income, it priced the income at market annuity rates in both. For those not yet being paid it also discounted back from retirement, using company bond yields before July 2010 and a rate based on the government's own pension discount rate after that. Part of a difference here may come from that change, or from annuity rates moving. ONS itself compares the two periods for all ages in its report on 2018 to 2020, and it is preparing one consistent series back to 2006. We will redo this page when it is out.",
            "ONS gives no margin of error with these tables, so small differences, such as those at 25 to 44, may be chance. Only 130 households aged 16 to 24 were surveyed in 2018 to 2020, so treat that pair with caution. ONS says the 2006 to 2008 figures rest on half the sample.",
            "It says nothing about why the figures differ.",
          ],
        },
        {
          heading: "Why 65 and over says",
          headingEmphasis: "at most",
          paragraphs: [
            "The ONS file for 2006 to 2008 does give a 65 and over figure, £702,300, but it is the medians of three older groups added together, so it is not a median and we do not use it. Those groups are ages 65 to 74 (£300,200), 75 to 84 (£225,200) and 85 and over (£176,900). For 2018 to 2020 the table gives only 65 and over together. The median of a combined group cannot be higher than the highest median among its parts, so the 2006 to 2008 median for 65 and over was at most £300,200. That is at most £386,000 in 2018 to 2020 prices, and the rise since is about £81,700 or more.",
          ],
        },
        {
          heading: "Why it stops in March 2020",
          paragraphs: [
            "ONS changed how it values private pensions again from April 2020 and says totals from then on are not comparable with earlier ones. On the new method it puts the middle household in 2018 to 2020 at £282,200, not £302,500, and it has not yet published 2006 to 2008 on that method.",
            "In a notice of 3 December 2026 ONS said errors in some pensions affect April 2018 to March 2022. It will publish corrected tables, so the 2018 to 2020 figures on this page may change.",
          ],
        },
        {
          heading: "How far to trust the survey",
          paragraphs: [
            "In June 2025 the accredited official statistics status of the Wealth and Assets Survey was suspended for April 2020 to March 2022 and later releases, mainly because fewer households were answering. The two periods used here are earlier. The survey also misses much of the wealth of the very richest households.",
          ],
        },
      ],
    },
    methodology: `
      <p>Tables used, all under the Open Government Licence v3.0 and accessed 2026-12-23.</p>
      <ul>
        <li>ONS ad hoc 006054, Breakdown of total wealth by age band of household reference person, Great Britain, July 2006 to June 2014, released 25 August 2016. Only the July 2006 to June 2008 columns are used.</li>
        <li>ONS ad hoc 14240, Mean and median wealth by component and age of household reference person, Great Britain, April 2018 to March 2020, Table 1, released 3 February 2022 and corrected 16 May 2025.</li>
        <li>ONS Total wealth: wealth in Great Britain, Table 2.15, CPIH deflators, published 24 January 2025.</li>
      </ul>
      <p>Formula: value in April 2018 to March 2020 prices = July 2006 to June 2008 value × 1.331203 ÷ 1.035277, rounded to the nearest £100.</p>
      <p>The ONS comparison of the two periods for all ages: <a href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/totalwealthingreatbritain/april2018tomarch2020">Household total wealth in Great Britain: April 2018 to March 2020</a>. On how pensions were valued: ONS, <a href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/articles/estimatingdefinedbenefitpensionwealthingreatbritain/december2024">Estimating defined benefit pension wealth in Great Britain</a>, 6 December 2024. On the £282,200: ONS, <a href="https://www.ons.gov.uk/peoplepopulationandcommunity/personalandhouseholdfinances/incomeandwealth/bulletins/applyingupdatedpensionmethodologytohouseholdtotalwealthingreatbritainestimates/april2018tomarch2020">Applying updated pension methodology to household total wealth estimates</a>, 7 July 2026.</p>
      <p>The 65 and over median in ad hoc 006054 is the three older groups' medians added together, so it is not used. The 2012 to 2014 column of that file was later revised by ONS and is not used.</p>
    `,
    related: [
      {
        domain: "Wealth · Great Britain",
        title: "Total household wealth by decile",
        finding: `In April 2020 to March 2022 the wealthiest tenth of households held <b>£5.5tn</b> and the least wealthy tenth £13.9bn. ${WAS_PENSION_CORRECTION_SHORT}`,
        to: "/charts/wealth-by-decile",
        sparkType: "bar",
      },
      {
        domain: "Wealth · UK",
        title: "Who owns wealth in the UK?",
        finding: "The top 10% of adults hold <b>57%</b> of net personal wealth (WID, 2025).",
        to: "/charts/wealth-shares",
        sparkType: "line",
      },
      {
        domain: "Housing · England and Wales",
        title: "House price to earnings ratio, 1997–2025",
        finding: "London's ratio peaked at <b>12.9×</b> in 2021 (10.6× in 2025).",
        to: "/charts/housing-affordability",
        sparkType: "line",
      },
    ],
  },
}
