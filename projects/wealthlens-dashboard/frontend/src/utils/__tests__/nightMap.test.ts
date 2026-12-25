// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  BY_REGION,
  copyText,
  councilMeta,
  COUNCILS,
  countIn,
  COUNTS,
  DARKEST,
  FULL_FROM,
  lightOf,
  LONDON,
  placeText,
  share,
  slugOf,
  LIT_NOW,
  story,
  yearRuns,
} from "../nightMap"

const council = (name: string) => COUNCILS.find((entry) => entry.name === name)!

describe("the night map's figures", () => {
  it("draws every council ONS has a figure for, once", () => {
    expect(COUNCILS).toHaveLength(318)
    expect(new Set(COUNCILS.map(({ path }) => path)).size).toBe(318)
    for (const { name, path } of COUNCILS) expect(path, name).toMatch(/^M\d+ \d+l[-\d Mlz]+z$/)
    expect(LONDON).toHaveLength(33)
    expect(BY_REGION.flatMap(({ councils }) => councils)).toHaveLength(318)
    expect(BY_REGION.map(({ region }) => region)).toHaveLength(10)
  })

  it("gives every council its own plain link", () => {
    const slugs = COUNCILS.map(slugOf)
    expect(new Set(slugs).size).toBe(318)
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expect(slugOf(council("King's Lynn and West Norfolk"))).toBe("kings-lynn-and-west-norfolk")
  })

  it("says in a link's own words what the picture shows, with the cautions", () => {
    expect(councilMeta(council("Isles of Scilly"))).toEqual({
      title: "Isles of Scilly: a typical home cost 14.22 years' pay in 1998 and 16.96 in 2019",
      description:
        "ONS figures. Pay in 1998 was worked out from weekly pay. " +
        "The middle price of homes sold there, divided by the middle full-time pay for jobs there. " +
        "Press play and watch the map from 1997 to 2025.",
      imageAlt:
        "Isles of Scilly. A typical home cost 14.22 years' pay in 1998 and 16.96 in 2019. " +
        "Source: ONS. A map of England and Wales shows where it is.",
    })
  })

  it("copies only the cautions of the years it quotes", () => {
    const text = (name: string) => placeText(council(name), "PAGE")
    // Figures for 1998, 2009 and 2019 only.
    expect(text("Isles of Scilly")).toContain("Pay in 1998 was worked out from weekly pay.")
    expect(text("Isles of Scilly")).not.toContain("provisional")
    // The first figure is for 2003.
    expect(text("Cornwall")).not.toContain("weekly pay")
    expect(text("Cornwall")).toContain("Pay in 2025 is provisional.")
    for (const entry of COUNCILS) expect(placeText(entry, "PAGE")).toContain("accessed 2026-12-23.")
  })

  it("counts what the ONS bulletin of 26 March 2026 counts", () => {
    // "23 areas (7%)" in 2025, 25 areas (8%) in 2024, 31% in 2003 and 88% in 1997.
    expect(countIn(2025)).toEqual({ year: 2025, lit: 23, known: 317 })
    expect(countIn(2024).lit).toBe(25)
    expect(countIn(1997)).toEqual({ year: 1997, lit: 255, known: 289 })
    expect([1997, 2003, 2024, 2025].map((year) => Math.round(share(countIn(year))))).toEqual([
      88, 31, 8, 7,
    ])
    expect(LIT_NOW).toHaveLength(23)
  })

  it("supports the other sentences on the page", () => {
    expect([DARKEST.year, DARKEST.lit]).toEqual([2021, 10])
    expect(FULL_FROM).toBe(2003)
    for (const { year, known } of COUNTS) {
      if (year < FULL_FROM) expect(known, String(year)).toBeLessThan(300)
      else expect(known, String(year)).toBeGreaterThanOrEqual(316)
    }
  })

  it("keeps a year without a figure apart from a dark one", () => {
    expect(lightOf(council("County Durham"), 1997)).toBe("none")
    expect(lightOf(council("County Durham"), 2025)).toBe("lit")
    expect(lightOf(council("Kensington and Chelsea"), 1997)).toBe("dark")
    // Exactly five is not less than five.
    expect(lightOf({ ...council("Leeds"), ratio: [5] }, 1997)).toBe("dark")
    expect(lightOf({ ...council("Leeds"), ratio: [4.99] }, 1997)).toBe("lit")
  })

  it("tells one council's years", () => {
    expect(story(council("Leeds"))).toBe(
      "A typical home cost 3.36 years' pay in 1997 and 6.48 in 2025. Lit in 1997 to 2003.",
    )
    // Dark at 5.02 and 5.23, and at exactly 5.
    expect(story(council("Hartlepool"))).toMatch(
      /Lit in 1997 to 2006, 2009 to 2018 and 2020 to 2025\.$/,
    )
    expect(story(council("Kensington and Chelsea"))).toMatch(/Not lit in any year with a figure\.$/)
    expect(story(council("County Durham"))).toMatch(/The ONS has figures for 2003 to 2025\.$/)
    expect(story(council("Isles of Scilly"))).toMatch(
      /Not lit in any year with a figure\. The ONS has figures for 1998, 2009 and 2019\.$/,
    )
    expect(yearRuns([])).toBe("")
  })

  it("copies the figures with their source", () => {
    const text = copyText("https://example.test/night-map")
    for (const part of ["255 of the 289", "23 of 317", "Table 5c", "2026-12-23", "ons.gov.uk"]) {
      expect(text).toContain(part)
    }
  })
})
