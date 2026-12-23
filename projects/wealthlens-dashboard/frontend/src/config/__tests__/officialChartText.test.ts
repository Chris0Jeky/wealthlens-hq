/**
 * Ties the page text of the charts whose data was replaced with official
 * published figures to the committed data files, so the words and the data
 * cannot drift apart again. Each block reads public/data/<slug>.json from disk.
 */
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { OG_METADATA } from "@/constants/ogMetadata"
import { simpleChartTitles, chartConfigs } from "@/config/chartArticles"

const readJson = (name: string) => JSON.parse(readFileSync(resolve("public/data", name), "utf-8"))

describe("inheritance-tax page text matches HMRC Table 12.1 data", () => {
  const iht = readJson("inheritance-tax.json")
  const meta = readJson("inheritance-tax-metadata.json")

  it("cites the live HMRC page and the 2026-12-22 access date", () => {
    expect(iht.meta.url).toBe(
      "https://www.gov.uk/government/statistics/inheritance-tax-liabilities-statistics",
    )
    expect(meta.source_url).toBe(iht.meta.url)
    expect(iht.meta.accessed).toBe("2026-12-22")
    expect(meta.access_date).toBe("2026-12-22")
  })

  it("the summary is the last by_year row", () => {
    const last = iht.by_year[iht.by_year.length - 1]
    expect(iht.summary.year).toBe(last.year)
    expect(iht.summary.total_deaths).toBe(last.deaths)
    expect(iht.summary.taxed_pct).toBe(last.taxed_pct)
  })

  it("the three outcome shares of deaths add up to 100", () => {
    for (const row of iht.by_year) {
      expect(row.taxed_pct + row.not_taxed_pct + row.not_reporting_pct).toBeCloseTo(100, 1)
    }
  })

  it("the Open Graph subtitle states the data's own share of deaths and year", () => {
    const subtitle = OG_METADATA["inheritance-tax"].subtitle
    expect(subtitle).toContain(`${iht.summary.taxed_pct}% of UK deaths`)
    expect(subtitle).toContain(iht.summary.year)
    expect(subtitle).not.toMatch(/of UK estates/)
  })

  it("the page title does not call the share of deaths a share of estates", () => {
    expect(simpleChartTitles["inheritance-tax"]).not.toMatch(/Estates Actually Pay/)
    expect(simpleChartTitles["inheritance-tax"]).toContain("Deaths")
  })

  it("publishes no per-year estates or revenue series that HMRC does not provide", () => {
    for (const row of iht.by_year) {
      expect(row).not.toHaveProperty("liable")
      expect(row).not.toHaveProperty("revenue_bn")
    }
  })
})

describe("wage-stagnation page text matches ONS ASHE Table 1.1a data", () => {
  const wage = readJson("wage-stagnation.json")
  const rows: Array<{
    year: number
    nominal_weekly: number
    cpi_d7bt: number
    real_weekly: number
  }> = wage.data
  const at = (year: number) => rows.find((r) => r.year === year)!

  it("cites the live ONS dataset page, not the retired ashe1702 page", () => {
    expect(wage.source_url).toContain("/datasets/allemployeesashetable1")
    expect(JSON.stringify(wage)).not.toContain("ashe1702")
    expect(wage.access_date).toBe("2026-12-22")
  })

  it("the 2024-prices column is nominal x CPI D7BT 2024 / CPI of the year (our conversion)", () => {
    const cpi2024 = at(2024).cpi_d7bt
    for (const r of rows) {
      expect(r.real_weekly).toBeCloseTo((r.nominal_weekly * cpi2024) / r.cpi_d7bt, 1)
    }
    expect(wage.notes).toContain("our conversion")
    expect(wage.notes).toContain("ONS does not publish this real series")
  })

  it("the Open Graph claim (about 8% fall 2008 to 2012, about 1% above 2008 in 2025) holds in the data", () => {
    const fall = (at(2012).real_weekly / at(2008).real_weekly - 1) * 100
    expect(Math.round(-fall)).toBe(8)
    expect(Math.round((at(2025).real_weekly / at(2008).real_weekly - 1) * 100)).toBe(1)
    expect(OG_METADATA["wage-stagnation"].subtitle).toContain("in 2025 was about 1% above 2008")
    expect(OG_METADATA["wage-stagnation"].subtitle).toContain("about 8% from 2008 to 2012")
    expect(OG_METADATA["wage-stagnation"].subtitle).not.toMatch(/below their 2008 peak/)
  })

  it("names the series breaks in the data notes", () => {
    for (const word of ["2006", "SOC 2010", "SOC 2020", "furloughed", "2023"]) {
      expect(wage.notes).toContain(word)
    }
  })
})

describe("productivity-pay page text matches the ONS LZVB / KAB9 / L522 data", () => {
  const pp = readJson("productivity-pay.json").data as Array<{
    year: number
    productivity_index: number
    pay_index: number
    gap_pct: number
  }>
  const meta = readJson("productivity-pay-metadata.json")
  const at = (year: number) => pp.find((r) => r.year === year)!
  const config = chartConfigs["productivity-pay"]
  const pageText = JSON.stringify(config)

  it("starts in 2000 at 100 for both series and is not marked illustrative", () => {
    expect(pp[0]).toMatchObject({ year: 2000, productivity_index: 100, pay_index: 100 })
    expect(meta.data_type).toBe("static_published")
    expect(meta.description).toContain("2000")
    expect(pageText).not.toMatch(/1997|LZVD|L55O|illustrative/i)
  })

  it("the stat cards and lede state the data's own 2025 values", () => {
    const last = pp[pp.length - 1]
    expect(last.year).toBe(2025)
    const values = config.stats.map((s) => s.value)
    expect(values).toContain(String(Math.round(last.productivity_index)))
    expect(values).toContain(String(Math.round(last.pay_index)))
    expect(values).toContain((last.productivity_index - last.pay_index).toFixed(1))
    expect(config.lede).toContain(`${Math.round(last.productivity_index - 100)}%`)
    expect(config.lede).toContain(`${Math.round(last.pay_index - 100)}%`)
  })

  it("the 2008, 2018, 2010 and 2025 statements in the article hold in the data", () => {
    const text = JSON.stringify(config.article)
    const pct = (a: number, b: number) => ((a / b - 1) * 100).toFixed(1)
    expect(text).toContain(
      `${pct(at(2018).pay_index, at(2008).pay_index).replace("-", "")}% below 2008`,
    )
    // Rounded: dividing the rounded indices gives 4.7%, the ONS values themselves 4.8%.
    expect((at(2025).pay_index / at(2008).pay_index - 1) * 100).toBeCloseTo(4.75, 0)
    expect(text).toContain("about 5% above 2008")
    expect(text).toContain(`${at(2025).gap_pct}% in 2025`)
    expect(at(2010).productivity_index).toBeGreaterThan(at(2010).pay_index)
    for (let y = 2001; y <= 2009; y++) {
      expect(at(y).pay_index).toBeGreaterThan(at(y).productivity_index)
    }
    for (let y = 2010; y <= 2025; y++) {
      expect(at(y).productivity_index).toBeGreaterThan(at(y).pay_index)
    }
  })

  it("the Open Graph subtitle uses the same rounded growth figures", () => {
    const last = pp[pp.length - 1]
    const sub = OG_METADATA["productivity-pay"].subtitle
    expect(sub).toContain(`about ${Math.round(last.productivity_index - 100)}%`)
    expect(sub).toContain(`about ${Math.round(last.pay_index - 100)}%`)
  })
})

describe("tax-composition page text matches the HMRC NS_Table data", () => {
  const tc = readJson("tax-composition.json")
  const meta = readJson("tax-composition-metadata.json")
  const config = chartConfigs["tax-composition"]
  const rows = (tc.data ?? tc) as Array<Record<string, number | string>>
  const last = rows[rows.length - 1]

  it("covers 2018-19 to 2025-26 as published static data", () => {
    expect(rows.map((r) => r.year)).toEqual([
      "2018-19",
      "2019-20",
      "2020-21",
      "2021-22",
      "2022-23",
      "2023-24",
      "2024-25",
      "2025-26",
    ])
    expect(meta.data_type).toBe("static_published")
    expect(meta.access_date).toBe("2026-12-22")
  })

  it("the lede and stat cards quote the latest year's data", () => {
    expect(last.year).toBe("2025-26")
    expect(config.lede).toContain(`${last.work_pct}%`)
    expect(config.lede).toContain(`${last.wealth_pct}%`)
    expect(config.lede).toContain(`£${Number(last.work_taxes_bn).toFixed(1)}bn`)
    expect(config.lede).toContain(`£${Number(last.wealth_taxes_bn).toFixed(1)}bn`)
    const values = config.stats.map((s) => s.value)
    expect(values).toContain(String(last.work_pct))
    expect(values).toContain(String(last.wealth_pct))
    expect(values).toContain(Number(last.income_tax_bn).toFixed(1))
    expect(values).toContain(Number(last.cgt_bn).toFixed(1))
  })

  it("the Open Graph subtitle uses the same shares", () => {
    const sub = OG_METADATA["tax-composition"].subtitle
    expect(sub).toContain(`${last.work_pct}%`)
    expect(sub).toContain(`${last.wealth_pct}%`)
  })

  it("no longer carries the unsourced claims", () => {
    const text = JSON.stringify(config) + JSON.stringify(OG_METADATA["tax-composition"])
    expect(text).not.toMatch(
      /illustrative|15 trillion|13×|taxes work, not wealth|redistributes from/i,
    )
  })
})

describe("remaining chart text ties to the data files and drops unsupported claims", () => {
  const rowsOf = (name: string) => readJson(name).data as Array<Record<string, number | string>>

  it("wealth-shares text quotes the plotted WID values and drops the invented method lines", () => {
    const ws = rowsOf("wealth-shares.json")
    const v = (pct: string, year: number) =>
      (Number(ws.find((r) => r.percentile === pct && r.year === year)!.value) * 100).toFixed(1)
    const config = chartConfigs["wealth-shares"]
    const text = JSON.stringify(config)
    expect(v("p90p100", 2025)).toBe("57.1")
    expect(v("p90p100", 1990)).toBe("51.6")
    expect(config.lede).toContain(`${v("p90p100", 2025)}%`)
    expect(config.lede).toContain(`${v("p90p100", 1990)}%`)
    expect(text).toContain(`${v("p99p100", 2025)}%`)
    expect(text).not.toMatch(/steady|Forbes|Rich List|estate-multiplier|Very high|left-behind/i)
    expect(OG_METADATA["wealth-shares"].subtitle).toContain("adults")
  })

  it("housing-affordability OG subtitle matches the England and Wales values in the data", () => {
    const hs = rowsOf("housing-affordability.json")
    const ew = (year: number) =>
      hs.find((r) => r.region === "England and Wales" && r.year === year)!.ratio
    const og = OG_METADATA["housing-affordability"]
    expect(og.subtitle).toContain(`${ew(2025)} times`)
    expect(og.subtitle).toContain(`${ew(1997)} times`)
    expect(og.title).not.toMatch(/crisis/i)
  })

  it("wealth-by-decile OG subtitle matches the decile totals", () => {
    const dec = rowsOf("wealth-by-decile.json")
    const total = dec.reduce((s, r) => s + Number(r.total_wealth_bn), 0)
    const bottomHalf = dec.slice(0, 5).reduce((s, r) => s + Number(r.total_wealth_bn), 0)
    const sub = OG_METADATA["wealth-by-decile"].subtitle
    expect(sub).toContain(`${((bottomHalf / total) * 100).toFixed(1)}%`)
    expect(sub).toContain(`${((Number(dec[9].total_wealth_bn) / total) * 100).toFixed(1)}%`)
  })

  it("cgt-concentration OG text uses the HMRC 2024-25 figures and names the tax year", () => {
    const og = OG_METADATA["cgt-concentration"]
    // HMRC Table 2.1a 2024-25: 2m+ is 8k of 551k taxpayers and 64,951 of 119,258 pounds million.
    expect(((8 / 551) * 100).toFixed(1)).toBe("1.5")
    expect(((64951 / 119258) * 100).toFixed(1)).toBe("54.5")
    expect(og.subtitle).toContain("2024-25")
    expect(og.subtitle).toContain("1.5%")
    expect(og.subtitle).toContain("54.5%")
    expect(og.subtitle).not.toMatch(/78%|5,000/)
  })

  it("no toolbar title repeats the unit shown beside it", () => {
    for (const { toolbar } of Object.values(chartConfigs)) {
      if (toolbar.unit) expect(toolbar.title).not.toContain(`(${toolbar.unit.charAt(0)}`)
    }
  })

  it("no related card repeats the retired GDHI, 1997-base or 93/7 figures", () => {
    const text = JSON.stringify(chartConfigs["productivity-pay"].related)
    expect(text).not.toMatch(/4×|~21 points|1997|93%/)
  })
})

describe("wealth-by-age page text matches the ONS by-age data", () => {
  const rows: Record<string, number | string | boolean>[] = readJson("wealth-by-age.json").data
  const row = (age: string) => rows.find((r) => r.age_band === age)!
  const pounds = (value: unknown) => `\u00a3${Number(value).toLocaleString("en-GB")}`
  const then = (age: string) => pounds(row(age).median_2006_08_in_2018_20_prices_gbp)
  const now = (age: string) => pounds(row(age).median_2018_20_gbp)
  const config = chartConfigs["wealth-by-age"]!
  const page = JSON.stringify(config)

  it("quotes both periods for each age in the lede and stat cards", () => {
    for (const age of ["25 to 34", "55 to 64"]) {
      expect(config.lede).toContain(then(age))
      expect(config.lede).toContain(now(age))
    }
    for (const age of ["25 to 34", "35 to 44", "55 to 64"]) {
      const card = config.stats.find((s) => s.label === `Aged ${age}`)!
      expect(card.value).toBe(now(age))
      expect(card.description).toContain(then(age))
    }
    expect(page).toContain(`from ${then("All ages")} to ${now("All ages")}`)
  })

  it("words the 65 and over figure as a limit everywhere and says why the ONS one is not used", () => {
    const rise =
      Number(row("65 and over").median_2018_20_gbp) -
      Number(row("65 and over").median_2006_08_in_2018_20_prices_gbp)
    expect(page).toContain(`about ${pounds(rise)} or more`)
    expect(page.match(/386,000/g)!.length).toBe(page.match(/at most \u00a3386,000/g)!.length)
    // The figure in the ONS file is a sum of medians: named only to say it is not used.
    expect(page.match(/702,300/g)).toHaveLength(1)
    expect(page).toContain("£702,300, but it is the medians of three older groups added together")
    expect(300_200 + 225_200 + 176_900).toBe(702_300)
    for (const part of [300_200, 225_200, 176_900]) expect(page).toContain(`(${pounds(part)})`)
  })

  it("shares the same figures on the social card", () => {
    const subtitle = OG_METADATA["wealth-by-age"]!.subtitle
    expect(subtitle).toContain(then("25 to 34"))
    expect(subtitle).toContain(now("25 to 34"))
  })
})
