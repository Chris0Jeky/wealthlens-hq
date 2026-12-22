/**
 * Ties the page text of the charts whose data was replaced with official
 * published figures to the committed data files, so the words and the data
 * cannot drift apart again. Each block reads public/data/<slug>.json from disk.
 */
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { OG_METADATA } from "@/constants/ogMetadata"
import { simpleChartTitles } from "@/config/chartArticles"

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
