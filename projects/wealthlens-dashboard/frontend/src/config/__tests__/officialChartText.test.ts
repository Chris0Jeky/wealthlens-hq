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

  it("the Open Graph claim (about 8% fall 2008 to 2012, near 2008 level in 2024) holds in the data", () => {
    const fall = (at(2012).real_weekly / at(2008).real_weekly - 1) * 100
    expect(Math.round(-fall)).toBe(8)
    expect(Math.abs(at(2024).real_weekly / at(2008).real_weekly - 1)).toBeLessThan(0.01)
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
    expect(text).toContain(`${pct(at(2025).pay_index, at(2008).pay_index)}% above 2008`)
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
