import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { describe, expect, it } from "vitest"
import { WAS_PENSION_CORRECTION } from "@/constants/wasCaveat"

/**
 * Any page that prints the survey's accreditation caveat is printing its April 2018 to
 * March 2022 figures, so it has to print the ONS pension notice too. The list is read from
 * the source, so a new page is covered the day it is added.
 */
const SRC = join(process.cwd(), "src")

/** Uses the caveat with figures from an unaffected period. */
const UNAFFECTED: Record<string, string> = {
  // The simulator's figures are from April 2016 to March 2018, before the affected rounds.
  "components/WealthTaxSimulator.vue": "2016 to 2018",
}

/** Carries its own sentence about the same notice, worded for the two rounds it compares. */
const OWN_WORDING = ["components/WealthByAgeChart.vue"]

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return name.endsWith(".vue") ? [path] : []
  })
}

const templateOf = (source: string) => source.slice(source.indexOf("<template"))
const pages = vueFiles(SRC)
  .map((path) => ({
    name: relative(SRC, path).replaceAll("\\", "/"),
    template: templateOf(readFileSync(path, "utf8")),
  }))
  .filter(({ template }) =>
    /WAS_ACCREDITATION_LOSS|accredited (official )?statistics status/.test(template),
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
})
