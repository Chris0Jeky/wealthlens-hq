/**
 * Ties the opening words of the short chart pages to the committed data files. Each figure
 * is worked out here from public/data and then looked for in the text.
 */
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { chartConfigs, simpleChartTitles } from "../chartArticles"
import { CHART_INTROS } from "../chartIntros"
import { MINUTE_QUESTIONS } from "../questions"

const readJson = (name: string) => JSON.parse(readFileSync(resolve("public/data", name), "utf-8"))
const words = (name: string) => [CHART_INTROS[name]!.headline, ...CHART_INTROS[name]!.lede]

describe("chart introductions", () => {
  it("cover every chart without a full article, except the one still waiting", () => {
    const short = Object.keys(simpleChartTitles)
    // wealth-by-decile: its figures need the ONS pension notice beside them (#843) first.
    expect(Object.keys(CHART_INTROS).sort()).toEqual(
      short.filter((name) => name !== "wealth-by-decile").sort(),
    )
    for (const name of short) expect(chartConfigs).not.toHaveProperty(name)
  })

  it.each(Object.entries(CHART_INTROS))("%s is plain text of a readable length", (_name, intro) => {
    expect(intro.headline.length).toBeLessThanOrEqual(75)
    expect(intro.headline).not.toMatch(/[.<>]$/)
    for (const paragraph of intro.lede) {
      expect(paragraph).not.toMatch(/[<>]|decile|cumulative/i)
      expect(paragraph.length).toBeLessThan(330)
    }
  })

  it.each([
    ["cgt-concentration", "CgtConcentrationChart"],
    ["inheritance-tax", "InheritanceTaxChart"],
  ])("%s says which of the chart's views its reading help is for", (name, component) => {
    const source = readFileSync(resolve(`src/components/${component}.vue`), "utf-8")
    const views = [...source.matchAll(/\{ id: "\w+", label: "([^"]+)" \}/g)].map((m) => m[1])
    expect(views).toHaveLength(2)
    const help = CHART_INTROS[name]!.lede.filter((text) => /\b(bars?|line|ring)\b/.test(text))
    expect(help).toHaveLength(1)
    expect(help[0]).toContain(`In the first view, ${views[0]},`)
  })

  it("leaves the front page's titles neutral, so its questions are not answered there", () => {
    expect(MINUTE_QUESTIONS.length).toBeGreaterThan(0)
    for (const title of Object.values(simpleChartTitles)) {
      expect(title).not.toMatch(/\d%|1 in|fewer|most /i)
    }
  })
})

describe("housing-affordability words match the ONS ratios", () => {
  const rows: { region: string; year: number; ratio: number }[] = readJson(
    "housing-affordability.json",
  ).data
  const [headline, first, second] = words("housing-affordability")
  const regions = [...new Set(rows.map((r) => r.region))].filter(
    (region) => !["England", "England and Wales"].includes(region),
  )
  const at = (region: string, year: number) =>
    rows.find((r) => r.region === region && r.year === year)!.ratio.toFixed(1)
  const peakYear = (region: string) =>
    rows.filter((r) => r.region === region).reduce((a, b) => (b.ratio > a.ratio ? b : a)).year

  it("names the highest and lowest region in the latest year", () => {
    const latest = Math.max(...rows.map((r) => r.year))
    const ranked = [...regions].sort((a, b) => Number(at(b, latest)) - Number(at(a, latest)))
    expect([ranked[0], ranked.at(-1)]).toEqual(["London", "North East"])
    expect(headline).toContain(
      `${at("London", latest)} years' pay in London and ${at("North East", latest)} in the North East`,
    )
    expect(headline).toContain(`In ${latest} `)
    expect(first).toContain(`In ${latest} `)
    expect(first).toContain(`cost ${at("London", latest)} times`)
    expect(first).toContain(`cost ${at("North East", latest)} times`)
  })

  it("gives the 1997 figures and the peak years", () => {
    expect(first).toContain(
      `In 1997 the two figures were ${at("London", 1997)} and ${at("North East", 1997)}`,
    )
    expect(regions).toHaveLength(10)
    for (const region of regions) expect(peakYear(region)).toBe(region === "Wales" ? 2007 : 2021)
    expect(second).toContain("highest in 2021, and in Wales in 2007")
  })
})

describe("cgt-concentration words match HMRC Table 2.1a", () => {
  const rows: {
    band_lower: number
    num_taxpayers_thousands: number
    total_gains_millions: number
    tax_year: string
  }[] = readJson("cgt-concentration.json").data
  const [, first] = words("cgt-concentration")
  const largest = rows.filter((r) => r.band_lower >= 2_000_000)
  const sum = (list: typeof rows, key: "num_taxpayers_thousands" | "total_gains_millions") =>
    list.reduce((total, row) => total + row[key], 0)

  it("counts the taxpayers and the share of gains above £2 million", () => {
    expect(first).toContain(`In ${rows[0]!.tax_year}, ${sum(rows, "num_taxpayers_thousands")},000`)
    expect(first).toContain(`About ${sum(largest, "num_taxpayers_thousands")},000 of them`)
    const share = (sum(largest, "total_gains_millions") / sum(rows, "total_gains_millions")) * 100
    expect(first).toContain(`they made ${share.toFixed(1)}% of the gains`)
  })
})

describe("wage-stagnation words match the ONS survey in 2024 prices", () => {
  const rows: { year: number; real_weekly: number }[] = readJson("wage-stagnation.json").data
  const [, first] = words("wage-stagnation")
  const change = (from: number, to: number) => {
    const pay = (year: number) => rows.find((r) => r.year === year)!.real_weekly
    return Math.round((pay(to) / pay(from) - 1) * 100)
  }

  it("gives the fall to the lowest year after 2008 and the level in the latest year", () => {
    const since = rows.filter((r) => r.year >= 2008)
    const lowest = since.reduce((a, b) => (b.real_weekly < a.real_weekly ? b : a)).year
    const latest = Math.max(...rows.map((r) => r.year))
    expect(first).toContain(`fell by about ${-change(2008, lowest)}% from 2008 to ${lowest}`)
    expect(first).toContain(`In ${latest} it was about ${change(2008, latest)}% above its 2008`)
  })
})

describe("inheritance-tax words match HMRC Table 12.1", () => {
  const iht = readJson("inheritance-tax.json") as {
    summary: { year: string; taxed_pct: number }
    by_year: { year: string; taxed_pct: number }[]
  }
  const [headline, first] = words("inheritance-tax")
  const byShare = [...iht.by_year].sort((a, b) => a.taxed_pct - b.taxed_pct)

  it("gives the latest share and the lowest and highest years", () => {
    expect(headline).toContain("Fewer than 1 in 20")
    expect(iht.summary.taxed_pct).toBeLessThan(5)
    expect(first).toContain(`in the ${iht.summary.year} tax year, ${iht.summary.taxed_pct}%`)
    const [low, high] = [byShare[0]!, byShare.at(-1)!]
    expect(first).toContain(`as low as ${low.taxed_pct}%, in ${low.year},`)
    expect(first).toContain(`as high as ${high.taxed_pct}%, in ${high.year}`)
    expect(first).toContain(`Since ${iht.by_year[0]!.year} `)
  })
})
