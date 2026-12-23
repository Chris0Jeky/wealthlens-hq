import { describe, it, expect } from "vitest"
import { chartConfigs } from "../chartArticles"
import { HOME_PILLARS } from "../homePillars"
import { VALID_CHART_NAMES, WITHDRAWN_CHARTS } from "@/constants/charts"

/** Every `/charts/<slug>` written out in a string. Template links (`${name}`) are skipped. */
function chartSlugs(text: string): string[] {
  return [...text.matchAll(/\/charts\/([a-z0-9][a-z0-9-]*)/g)].map((m) => m[1]!)
}

/** The shipped source, so header, footer, nav and page links are covered too. */
const SOURCES = import.meta.glob(["../../**/*.{ts,vue}", "!../../**/__tests__/**"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

describe("internal chart links", () => {
  it("points every related card at a published chart", () => {
    const links = Object.values(chartConfigs).flatMap((c) => c.related.map((r) => r.to))
    expect(links.length).toBeGreaterThan(0)
    for (const to of links) {
      for (const slug of chartSlugs(to)) expect(VALID_CHART_NAMES).toContain(slug)
    }
  })

  it("points every link in a chart article at a published chart", () => {
    for (const [name, config] of Object.entries(chartConfigs)) {
      expect(VALID_CHART_NAMES, `article ${name}`).toContain(name)
      for (const slug of chartSlugs(JSON.stringify(config))) {
        expect(VALID_CHART_NAMES, `link in article ${name}`).toContain(slug)
      }
    }
  })

  it("lists only published charts in the home pillars", () => {
    const slugs = HOME_PILLARS.flatMap((p) => p.charts)
    expect(slugs.length).toBeGreaterThan(0)
    for (const slug of slugs) expect(VALID_CHART_NAMES).toContain(slug)
  })

  it("has no written-out link to an unpublished chart anywhere in the source", () => {
    const links = Object.entries(SOURCES).flatMap(([file, text]) =>
      chartSlugs(text).map((slug) => ({ file, slug })),
    )
    expect(links.length).toBeGreaterThan(0)
    expect(links.filter((l) => !VALID_CHART_NAMES.has(l.slug))).toEqual([])
  })

  it("sends readers of a withdrawn chart only to a published one", () => {
    for (const { replacement } of Object.values(WITHDRAWN_CHARTS)) {
      if (replacement) expect(VALID_CHART_NAMES).toContain(replacement)
    }
    expect(WITHDRAWN_CHARTS["generational-wealth"]!.replacement).toBe("wealth-by-age")
  })

  it("keeps withdrawn charts out of the published list", () => {
    for (const slug of Object.keys(WITHDRAWN_CHARTS)) {
      expect(VALID_CHART_NAMES.has(slug)).toBe(false)
    }
  })
})
