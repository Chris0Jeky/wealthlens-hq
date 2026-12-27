// @vitest-environment node
import { describe, expect, it } from "vitest"
import { layout, tenthPicture } from "../tenth-picture"
import wealthByDecile from "../../public/data/wealth-by-decile.json"
import { TENTHS } from "../../src/utils/wealthResult"

describe("the pictures of a wealth calculator result", () => {
  it("are 1200 by 630 and small enough for messengers, each its own", async () => {
    const pictures = await Promise.all(TENTHS.map(tenthPicture))
    for (const png of pictures) {
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
      expect(png.length).toBeLessThan(100 * 1024)
    }
    expect(new Set(pictures.map((png) => png.toString("base64"))).size).toBe(10)
  }, 30_000)

  it("mark the right tenth in red, and make each bar as tall as its wealth", () => {
    // Every coloured box, in order: a bar and a square for each tenth.
    const boxes = (tenth: number) =>
      [...JSON.stringify(layout(tenth)).matchAll(/"height":(\d+)[^}]*"backgroundColor":"(#\w+)"/g)]
        .slice(-20)
        .map(([, height, colour]) => ({ height: Number(height), red: colour === "#c8161d" }))
    for (const tenth of TENTHS)
      expect(boxes(tenth).flatMap(({ red }, i) => (red ? [i] : []))).toEqual([
        2 * tenth - 2,
        2 * tenth - 1,
      ])
    const bars = boxes(1).filter((_, i) => i % 2 === 0)
    wealthByDecile.data.forEach(({ total_wealth_bn }, i) =>
      expect(bars[i].height / bars[9].height).toBeCloseTo(total_wealth_bn / 5523.2, 2),
    )
  })

  it("say the tenth, the question and the source, and no amount", () => {
    const said = JSON.stringify(layout(7))
    for (const part of ["the 7th tenth", "And yours?", "Source: ONS survey, 2020 to 2022;"])
      expect(said).toContain(part)
    expect(said).not.toContain("£")
    expect(said).toContain("accreditation suspended in 2025")
    expect(said).toContain("ONS will correct these figures.")
  })
})
