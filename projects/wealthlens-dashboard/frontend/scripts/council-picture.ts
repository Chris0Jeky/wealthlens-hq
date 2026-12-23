/**
 * The share picture of one council on the night map: its name, its first and latest figure with
 * their years, the source, and where it is.
 *
 * Messengers show the 1200 pixels at about 300, so nothing a reader needs is set below 34 pixels.
 * Only the credit for the outlines is smaller; it is on the page as well. The pictures are drawn
 * when the site is built (scripts/council-pages.ts) and are not committed.
 */
import satori from "satori"
import { Resvg } from "@resvg/resvg-js"
import { COUNCILS, lightOf, MAP, MAP_CREDIT, spanOf, type Council } from "../src/utils/nightMap"
import { loadFonts } from "./og-fonts"
import { encodePalettePng } from "./palette-png"

type SatoriNode = Parameters<typeof satori>[0]

const NIGHT = "#0e0d0b"
const LAND = "#675f52"
const TEXT = "#f4efe6"
const SOFT = "#b9b1a4"
const LIT = "#ffcb52"

const WIDTH = 1200
const HEIGHT = 630
const MAP_HEIGHT = 556
const SCALE = MAP_HEIGHT / MAP.height
/** The map stands at the right edge; its empty north-west leaves room for the words. */
const MAP_LEFT = WIDTH - MAP.width * SCALE - 26
/** A little high, so that the ring around the Isles of Scilly fits below. */
const MAP_TOP = 18

const fonts = loadFonts()

const svg = (inside: string) =>
  new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">${inside}</svg>`,
    { font: { loadSystemFonts: false } },
  ).render()
const onMap = (inside: string) =>
  `<g transform="translate(${MAP_LEFT} ${MAP_TOP}) scale(${SCALE})">${inside}</g>`

/** The night and the land, the same behind every council, so they are drawn once. */
const land = svg(
  `<rect width="100%" height="100%" fill="${NIGHT}"/>` +
    onMap(
      `<path d="${COUNCILS.map((council) => council.path).join("")}" fill="${LAND}" stroke="${NIGHT}" stroke-width="5"/>`,
    ),
).pixels

/** Lay a drawing with see-through parts over the land. The renderer's colours are premultiplied. */
function overLand(top: Uint8Array): Uint8Array {
  const out = Uint8Array.from(land)
  for (let i = 0; i < out.length; i += 4) {
    const alpha = top[i + 3]
    if (alpha === 0) continue
    for (let c = i; c < i + 3; c++) out[c] = top[c] + (out[c] * (255 - alpha)) / 255
  }
  return out
}

/** The box around an outline made of "M x y l dx dy ... z" pieces. */
export function boxOf(path: string) {
  const xs: number[] = []
  const ys: number[] = []
  for (const [, start, steps] of path.matchAll(/M([^l]+)l([^z]+)z/g)) {
    let [x, y] = start.match(/-?\d+/g)!.map(Number)
    xs.push(x)
    ys.push(y)
    const moves = steps.match(/-?\d+/g)!.map(Number)
    for (let i = 0; i < moves.length; i += 2) {
      x += moves[i]
      y += moves[i + 1]
      xs.push(x)
      ys.push(y)
    }
  }
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    size: Math.max(right - left, bottom - top),
  }
}

/** One council bright, with a ring around it. */
function whereItIs(council: Council): string {
  const { x, y, size } = boxOf(council.path)
  const ring = (colour: string, width: number) =>
    `<circle cx="${x}" cy="${y}" r="${Math.max(170, size / 2 + 70)}" fill="none" stroke="${colour}" stroke-width="${width}"/>`
  return onMap(
    `<path d="${council.path}" fill="${TEXT}" stroke="${TEXT}" stroke-width="9"/>` +
      ring(NIGHT, 40) +
      ring(TEXT, 18),
  )
}

const box = (style: Record<string, string | number>, children: unknown) => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
})

/** The words on the left, as satori takes them. */
export function words(council: Council): SatoriNode {
  const { length } = council.name
  const span = spanOf(council)
  // The same width for both figures, so that the words after them line up.
  const digits = Math.max(...span.map(({ ratio }) => String(ratio).length))
  const figure = ({ year, ratio }: { year: number; ratio: number }) =>
    box({ alignItems: "baseline" }, [
      box(
        {
          width: digits > 4 ? 256 : 210,
          fontSize: 88,
          fontWeight: 700,
          lineHeight: 1.12,
          color: lightOf(council, year) === "lit" ? LIT : TEXT,
        },
        String(ratio),
      ),
      box({ fontSize: 38, marginLeft: 12 }, `years' pay in ${year}`),
    ])
  return box(
    {
      flexDirection: "column",
      justifyContent: "center",
      width: "100%",
      height: "100%",
      padding: "0 0 0 52px",
      fontFamily: "Inter",
      color: TEXT,
    },
    [
      box(
        {
          maxWidth: 640,
          fontFamily: "Playfair Display",
          fontSize: length <= 12 ? 92 : length <= 24 ? 68 : 56,
          fontWeight: 700,
          lineHeight: 1.1,
          marginBottom: 20,
        },
        council.name,
      ),
      box({ fontSize: 38, color: SOFT }, "A typical home cost"),
      ...span.map(figure),
      box({ fontSize: 34, color: SOFT, marginTop: 22 }, "Source: ONS"),
      box({ fontSize: 15, color: SOFT, marginTop: 10 }, MAP_CREDIT),
    ],
  ) as SatoriNode
}

export async function councilPicture(council: Council): Promise<Buffer> {
  const text = await satori(words(council), { width: WIDTH, height: HEIGHT, fonts })
  const inner = text.slice(text.indexOf(">") + 1, text.lastIndexOf("</svg>"))
  return encodePalettePng(overLand(svg(whereItIs(council) + inner).pixels), WIDTH, HEIGHT)
}
