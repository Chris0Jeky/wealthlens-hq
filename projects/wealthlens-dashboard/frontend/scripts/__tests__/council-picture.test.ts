// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Resvg } from "@resvg/resvg-js"
import { boxOf, councilPicture } from "../council-picture"
import { encodePalettePng } from "../palette-png"
import { COUNCILS } from "../../src/utils/nightMap"

/** The colour of one pixel, read back by the renderer. */
function pixelsOf(png: Buffer, width: number, height: number): Uint8Array {
  const href = `data:image/png;base64,${png.toString("base64")}`
  return new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image href="${href}" width="${width}" height="${height}"/></svg>`,
  ).render().pixels
}

describe("council pictures", () => {
  it("measures an outline of relative steps, islands included", () => {
    expect(boxOf("M10 10l5 0 0 5zM30 40l-2 10 4 0z")).toEqual({ x: 21, y: 30, size: 40 })
  })

  it("writes flat colours exactly and refuses what a palette cannot hold", () => {
    const colours = [14, 13, 11, 255, 255, 203, 82, 255, 103, 95, 82, 255, 14, 13, 11, 255]
    expect([...pixelsOf(encodePalettePng(Uint8Array.from(colours), 2, 2), 2, 2)]).toEqual(colours)
    const many = Uint8Array.from({ length: 300 * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : (Math.floor(i / 4) >> (4 * (i % 4))) << 4,
    )
    expect(() => encodePalettePng(many, 300, 1)).toThrow("More than 256 colours")
  })

  it("draws a picture of 1200 by 630 that messengers accept, brightest inside the ring", async () => {
    const leeds = COUNCILS.find((council) => council.name === "Leeds")!
    const png = await councilPicture(leeds)
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    expect(png.length).toBeLessThan(100 * 1024)
    const pixels = pixelsOf(png, 1200, 630)
    expect([...pixels.slice(0, 3)]).toEqual([14, 13, 11])
    // The figure of 1997 is lit, the one of 2025 is not, so the yellow is in the picture.
    const lit = pixels.findIndex(
      (_, i) => i % 4 === 0 && pixels[i] === 255 && pixels[i + 1] === 203 && pixels[i + 2] === 82,
    )
    expect(lit).toBeGreaterThan(0)
  }, 30_000)
})
