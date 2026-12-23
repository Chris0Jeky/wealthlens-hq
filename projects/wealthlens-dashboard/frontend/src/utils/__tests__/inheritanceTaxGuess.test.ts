import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  AETR_BANDS,
  ENVELOPES,
  HIGHEST,
  LATEST,
  LOWEST,
  percent,
  scoreLine,
  YEARLY,
  yearlyLabel,
} from "../inheritanceTaxGuess"

// Read the file itself, so a figure retyped in the utility cannot agree with a retyped test.
const json = JSON.parse(
  readFileSync(resolve(__dirname, "../../../public/data/inheritance-tax.json"), "utf8"),
)

describe("inheritance tax figures", () => {
  it("takes the three shares of 2023-24 from the data file", () => {
    expect(LATEST.year).toBe("2023-24")
    expect([LATEST.taxed_pct, LATEST.not_taxed_pct, LATEST.not_reporting_pct]).toEqual([
      json.summary.taxed_pct,
      json.summary.not_taxed_pct,
      json.summary.not_reporting_pct,
    ])
  })

  it("rounds 4.72, 5.9 and 89.38 to 5, 6 and 89, which add to 100", () => {
    expect(ENVELOPES).toEqual({ paid: 5, sent: 6, plain: 89 })
    expect(ENVELOPES.paid + ENVELOPES.sent + ENVELOPES.plain).toBe(100)
  })

  it("has one bar per year in the data file, in order", () => {
    expect(YEARLY).toHaveLength(json.by_year.length)
    expect(YEARLY.map((row) => [row.year, row.taxedPct])).toEqual(
      json.by_year.map((row: { year: string; taxed_pct: number }) => [row.year, row.taxed_pct]),
    )
    expect(YEARLY[0].year).toBe("2001-02")
    expect(YEARLY.at(-1)?.year).toBe("2023-24")
  })

  it("finds the highest and lowest years the page names", () => {
    expect([HIGHEST.year, HIGHEST.taxedPct]).toEqual(["2006-07", 5.96])
    expect([LOWEST.year, LOWEST.taxedPct]).toEqual(["2009-10", 2.65])
  })

  it("says 'highest since' only while every year between is lower", () => {
    const between = YEARLY.slice(YEARLY.indexOf(HIGHEST) + 1, -1)
    expect(Math.max(...between.map((row) => row.taxedPct))).toBeLessThan(LATEST.taxed_pct)
  })

  it("prints shares the way HMRC does", () => {
    expect(percent(4.72)).toBe("4.72")
    expect(percent(3.9)).toBe("3.9")
    expect(percent(5)).toBe("5")
  })

  it("keeps HMRC's rate by size of estate, in its order", () => {
    expect(AETR_BANDS.map((band) => [band.estate, band.rate])).toEqual([
      ["£300,000 to £400,000", 4],
      ["£1 million to £1.5 million", 12],
      ["£1.5 million to £2 million", 19],
      ["£2 million to £7.5 million", 25],
      ["£7.5 million to £10 million", 23],
      ["Above £10 million", 18],
    ])
  })

  it("scores a guess against the 5", () => {
    expect(scoreLine(2)).toBe("You guessed 2, which is 3 too few.")
    expect(scoreLine(30)).toBe("You guessed 30, which is 25 too many.")
    expect(scoreLine(5)).toBe("You guessed 5. That is right to the nearest whole number.")
    expect(scoreLine(null)).toBe("You did not guess.")
  })

  it("describes the bars to a screen reader with the three figures it marks", () => {
    expect(yearlyLabel()).toBe(
      "Share of UK deaths that led to an inheritance tax charge, 2001-02 to 2023-24. " +
        "Highest 5.96% in 2006-07, lowest 2.65% in 2009-10, 4.72% in 2023-24, the highest since 2006-07.",
    )
  })
})
