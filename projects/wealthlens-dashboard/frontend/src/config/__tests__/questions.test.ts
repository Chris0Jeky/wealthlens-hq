// @vitest-environment node
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { SITE_URL } from "@/constants/site"
import { chartConfigs } from "../chartArticles"
import { VALID_CHART_NAMES } from "@/constants/charts"
import {
  CHART_QUESTIONS,
  MINUTE_QUESTIONS,
  nextQuestion,
  questionPath,
  questionShare,
} from "../questions"
import { TOOLS } from "../tools"

const frontend = resolve(__dirname, "../../..")

describe("one-minute questions", () => {
  it.each(MINUTE_QUESTIONS.map(({ slug }) => slug))(
    "%s has a page, a drawing and a share picture",
    (slug) => {
      expect(TOOLS.map((tool) => tool.to)).toContain(questionPath(slug))
      expect(existsSync(resolve(frontend, `src/assets/questions/${slug}.svg`))).toBe(true)
      // Width and height of a PNG are the first two numbers of its header chunk.
      const picture = readFileSync(resolve(frontend, `public/og/${slug}.png`))
      expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([1200, 630])
    },
  )

  it("leads through every question once and back to the start", () => {
    const slugs = MINUTE_QUESTIONS.map(({ slug }) => slug)
    const visited = [slugs[0]]
    while (visited.length < slugs.length) visited.push(nextQuestion(visited.at(-1)!))
    expect(visited).toEqual(slugs)
    expect(nextQuestion(slugs.at(-1)!)).toBe(slugs[0])
  })

  it("leads every chart to a question that exists and that the chart does not answer", () => {
    expect(Object.keys(CHART_QUESTIONS).sort()).toEqual([...VALID_CHART_NAMES].sort())
    const slugs = MINUTE_QUESTIONS.map(({ slug }) => slug)
    for (const slug of Object.values(CHART_QUESTIONS)) expect(slugs).toContain(slug)
    // The charts whose page or card gives a question's answer, or enough to spoil the guess.
    const spoilers: Record<string, string[]> = {
      "middle-household": ["wealth-by-decile", "wealth-by-age"],
      "hundred-children": [],
      "year-you-turned-18": ["housing-affordability"],
      "inheritance-tax-guess": ["inheritance-tax"],
      "pay-since-2008": ["productivity-pay", "wage-stagnation"],
      "capital-gains-guess": ["cgt-concentration"],
    }
    expect(Object.keys(spoilers).sort()).toEqual([...slugs].sort())
    for (const [chart, slug] of Object.entries(CHART_QUESTIONS)) {
      // A chart page also shows a card, with a finding, for each related chart.
      const cards = chartConfigs[chart]?.related.map(({ to }) => to.split("/").at(-1)!) ?? []
      for (const shown of [chart, ...cards]) {
        expect(spoilers[slug], `${chart} leads to ${slug} but shows ${shown}`).not.toContain(shown)
      }
    }
  })

  it("describes the share picture with the question and the drawing", () => {
    expect(questionShare("hundred-children")).toEqual({
      image: `${SITE_URL}/og/hundred-children.png`,
      imageAlt:
        "Of 100 children, how many live in a household with £1\u00a0million or more? A hundred small figures of children, all alike.",
    })
  })
})
