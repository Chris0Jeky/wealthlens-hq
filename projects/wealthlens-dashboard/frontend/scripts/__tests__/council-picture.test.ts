// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Resvg } from "@resvg/resvg-js"
import { boxOf, councilPicture, words } from "../council-picture"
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
    // Leeds is bright, and the light patch around it ends at the ring.
    const bright = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4)
      if ((i / 4) % 1200 > 690 && pixels[i] === 244) bright.add((i / 4) % 1200)
    const middle = (Math.min(...bright) + Math.max(...bright)) / 2
    const { x } = boxOf(leeds.path)
    const land = COUNCILS.map((council) => boxOf(council.path).x)
    expect(Math.max(...bright) - Math.min(...bright)).toBeLessThan(100)
    // Leeds lies in the eastern half of the map, which stands at the right of the picture.
    expect(x).toBeGreaterThan((Math.min(...land) + Math.max(...land)) / 2)
    expect(middle).toBeGreaterThan(900)
  }, 30_000)

  it("says the name, both figures with their years, and the source, lit figures in yellow", () => {
    const said = (name: string) =>
      JSON.stringify(words(COUNCILS.find((council) => council.name === name)!))
    const leeds = said("Leeds")
    for (const part of ["Leeds", "3.36", "years' pay in 1997", "6.48", "years' pay in 2025"])
      expect(leeds).toContain(JSON.stringify(part))
    expect(leeds).toContain("Source: ONS")
    expect(leeds.match(/#ffcb52/g)).toHaveLength(1)
    expect(said("Camden")).not.toContain("#ffcb52")
    expect(said("Isles of Scilly")).toContain("years' pay in 2019")
  })
})
