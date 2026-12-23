// @vitest-environment node
import { describe, expect, it } from "vitest"
import { layout, tenthPicture } from "../tenth-picture"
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

  it("say the tenth, the question and the source, and no amount", () => {
    const said = JSON.stringify(layout(7))
    for (const part of ["the 7th tenth", "And yours?", "Source: ONS, 2020 to 2022"])
      expect(said).toContain(part)
    expect(said).not.toContain("£")
    // The name, its bar and its square are red.
    expect(said.match(/#c8161d/g)).toHaveLength(3)
  })
})
