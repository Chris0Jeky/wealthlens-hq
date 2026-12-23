import { describe, expect, it } from "vitest"
import {
  BY_REGION,
  copyText,
  COUNCILS,
  countIn,
  COUNTS,
  DARKEST,
  FULL_FROM,
  lightOf,
  LONDON,
  share,
  STILL_LIT,
  story,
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

  it("counts what the ONS bulletin of 26 March 2026 counts", () => {
    // "23 areas (7%)" in 2025, 25 areas (8%) in 2024, 31% in 2003 and 88% in 1997.
    expect(countIn(2025)).toEqual({ year: 2025, lit: 23, known: 317 })
    expect(countIn(2024).lit).toBe(25)
    expect(countIn(1997)).toEqual({ year: 1997, lit: 255, known: 289 })
    expect([1997, 2003, 2024, 2025].map((year) => Math.round(share(countIn(year))))).toEqual([
      88, 31, 8, 7,
    ])
    expect(STILL_LIT).toHaveLength(23)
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
      "A typical home cost 3.36 years' pay in 1997 and 6.48 in 2025. Lit in 7 of 29 years, the last one 2003.",
    )
    expect(story(council("Hartlepool"))).toMatch(/Lit in 26 of 29 years, including 2025\.$/)
    expect(story(council("Kensington and Chelsea"))).toMatch(/Never lit\.$/)
    // County Durham has no figure before 2003.
    expect(story(council("County Durham"))).toMatch(/in 2003 and .* of 23 years|every year/)
  })

  it("copies the figures with their source", () => {
    const text = copyText("https://example.test/night-map")
    for (const part of ["255 of the 289", "23 of 317", "Table 5c", "2026-12-23", "ons.gov.uk"]) {
      expect(text).toContain(part)
    }
  })
})
