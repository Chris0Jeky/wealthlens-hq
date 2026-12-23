import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { SITE_URL } from "@/constants/site"
import { MINUTE_QUESTIONS, nextQuestion, questionPath, questionShare } from "../questions"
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

  it("describes the share picture with the question and the drawing", () => {
    expect(questionShare("hundred-children")).toEqual({
      image: `${SITE_URL}/og/hundred-children.png`,
      imageAlt:
        "Of 100 children, how many live in a household with £1\u00a0million or more? A hundred small figures of children, all alike.",
    })
  })
})
