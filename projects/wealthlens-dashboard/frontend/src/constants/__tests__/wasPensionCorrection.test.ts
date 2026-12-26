import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"
import { chartConfigs } from "@/config/chartArticles"
import {
  WAS_DATASET_NOTES,
  WAS_PENSION_CORRECTION,
  WAS_PENSION_CORRECTION_SHORT,
} from "@/constants/wasCaveat"

/**
 * Reads the source rather than rendering pages, so a file is covered the day it is added:
 *   - a template with the survey's accreditation caveat has to print the ONS notice too;
 *   - a file that names the April 2020 to March 2022 round has to use the notice, or be
 *     listed below with where the reader sees it instead.
 */
const SRC = join(process.cwd(), "src")

/** Uses the caveat with figures from an unaffected period. */
const UNAFFECTED: Record<string, string> = {
  // The simulator's figures are from April 2016 to March 2018, before the affected rounds.
  "components/WealthTaxSimulator.vue": "2016 to 2018",
}

/** Carries its own sentence about the same notice, worded for the two rounds it compares. */
const OWN_WORDING = ["components/WealthByAgeChart.vue"]

/** Names the round without the notice, for the reason given. */
const NAMES_THE_ROUND_ONLY: Record<string, string> = {
  "story/beats.ts": "shown by HundredHouseholdsView, which prints the notice",
  "utils/wealthDistribution.ts": "shown by the wealth tools, which print the notice",
  "utils/wealthPosition.ts": "shown by the wealth tools, which print the notice",
  "utils/wealthResult.ts": "link preview text for the calculator, with no survey figure in it",
  "views/HomeView.vue": "names the story's source, with no figure",
  "views/WealthCalculatorView.vue": "holds WealthCalculator, which prints the notice",
  "views/WealthScaleView.vue": "holds WealthScaleScroller, which prints the notice",
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path)
    return /\.(vue|ts)$/.test(name) ? [path] : []
  })
}

/** Script comments only. A template comment that names the round counts as naming it. */
const withoutComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
const files = sourceFiles(SRC).map((path) => ({
  name: relative(SRC, path).replaceAll("\\", "/"),
  source: withoutComments(readFileSync(path, "utf8")),
}))
const templateOf = (source: string) => source.slice(source.indexOf("<template"))
const pages = files
  .filter(({ name }) => name.endsWith(".vue"))
  .map(({ name, source }) => ({ name, template: templateOf(source) }))
  .filter(({ template }) =>
    /WAS_ACCREDITATION_LOSS|accredited (official )?statistics status/.test(template),
  )
const namesTheRound = files.filter(({ source }) =>
  /April\s+2020\s+to\s+March\s+2022|£13\.9bn|£5\.5tn/.test(source),
)

describe("the ONS notice of 3 December 2026", () => {
  it("names the date, the period and that figures may change", () => {
    expect(WAS_PENSION_CORRECTION).toContain("3 December 2026")
    expect(WAS_PENSION_CORRECTION).toContain("April 2018 to March 2022")
    expect(WAS_PENSION_CORRECTION).toContain("may change")
  })

  it("finds the pages that carry the survey caveat", () => {
    expect(pages.length).toBeGreaterThanOrEqual(6)
  })

  it.each(pages)("is shown on $name", ({ name, template }) => {
    if (name in UNAFFECTED) {
      expect(template).toContain(UNAFFECTED[name])
    } else if (OWN_WORDING.includes(name)) {
      expect(template).toMatch(/December\s+2026/)
    } else {
      expect(template).toContain("{{ WAS_PENSION_CORRECTION }}")
    }
  })
  it.each(namesTheRound)("is used or accounted for in $name", ({ name, source }) => {
    const uses = /WAS_PENSION_CORRECTION/.test(source)
    if (name in NAMES_THE_ROUND_ONLY) {
      expect(uses, "remove it from NAMES_THE_ROUND_ONLY").toBe(false)
    } else if (OWN_WORDING.includes(name)) {
      expect(source).toMatch(/December\s+2026/)
    } else {
      expect(uses).toBe(true)
    }
  })

  it("has no exemption left over from a file that moved or changed", () => {
    const names = namesTheRound.map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining(Object.keys(NAMES_THE_ROUND_ONLY)))
  })

  it("is on every link card that quotes the wealth-by-tenth figures", () => {
    const cards = Object.values(chartConfigs)
      .flatMap((config) => config.related ?? [])
      .filter((card) => card.to === "/charts/wealth-by-decile" && /£/.test(card.finding))
    expect(cards.length).toBeGreaterThanOrEqual(3)
    for (const card of cards) expect(card.finding).toContain(WAS_PENSION_CORRECTION_SHORT)
  })

  it("is on both dataset pages from the affected period", () => {
    expect(Object.keys(WAS_DATASET_NOTES).sort()).toEqual(["wealth-by-age", "wealth-by-decile"])
    for (const note of Object.values(WAS_DATASET_NOTES)) {
      expect(note).toContain(WAS_PENSION_CORRECTION)
    }
  })
})
