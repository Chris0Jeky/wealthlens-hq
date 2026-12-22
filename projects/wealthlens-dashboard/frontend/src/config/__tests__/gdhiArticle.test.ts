import { describe, expect, it } from "vitest"
import { chartConfigs } from "../chartArticles"
import dataset from "../../../public/data/gdhi-by-region.json"

/** The page text must quote the figures in the data file it sits beside. */
describe("gdhi-by-region article", () => {
  const areas = dataset.data
    .filter((r) => r.region !== "United Kingdom")
    .sort((a, b) => b.gdhi_per_head - a.gdhi_per_head)
  const uk = dataset.data.find((r) => r.region === "United Kingdom")
  const top = areas[0]
  const bottom = areas[areas.length - 1]
  const money = (n: number) => n.toLocaleString("en-GB")
  const { stats, lede } = chartConfigs["gdhi-by-region"]

  it("names the highest and lowest areas with their published values", () => {
    expect(stats.map((s) => s.value)).toEqual([
      money(top.gdhi_per_head),
      money(uk?.gdhi_per_head ?? NaN),
      money(bottom.gdhi_per_head),
      (top.gdhi_per_head / bottom.gdhi_per_head).toFixed(1),
    ])
    expect(stats[0].label).toContain(top.region)
    expect(stats[2].label).toContain(bottom.region)
    for (const value of [top.region, bottom.region, money(top.gdhi_per_head), String(top.year)]) {
      expect(lede).toContain(value)
    }
  })
})
