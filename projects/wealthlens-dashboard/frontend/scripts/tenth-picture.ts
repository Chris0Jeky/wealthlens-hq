/**
 * The share picture of one result of the wealth calculator: which tenth of households, what that
 * means, and the wealth of all ten tenths with that one in red. No amount is on it. It carries the
 * caveats that research/methodology/was-caveats.md asks of every chart from this survey.
 *
 * Messengers show the 1200 pixels at about 300, so nothing a reader needs is set below 34 pixels.
 * The ten pictures are drawn when the site is built (prerender.ts) and are not committed.
 */
import satori from "satori"
import { Resvg } from "@resvg/resvg-js"
import wealthByDecile from "../public/data/wealth-by-decile.json"
import { tenthMeans, tenthName } from "../src/utils/wealthResult"
import { loadFonts } from "./og-fonts"
import { encodePalettePng } from "./palette-png"

type SatoriNode = Parameters<typeof satori>[0]

const WIDTH = 1200
const HEIGHT = 630
const PAPER = "#f4efe6"
const INK = "#111111"
const SOFT = "#57514a"
const RED = "#c8161d"
/** 3:1 on the paper, as a chart needs. */
const OTHER = "#8a8378"

/** Billions of pounds held by each tenth, the poorest first (ONS Table 2.2). */
const WEALTH = wealthByDecile.data.map((row) => row.total_wealth_bn)
const TALLEST = 420

const fonts = loadFonts()

const box = (style: Record<string, string | number>, children?: unknown) => ({
  type: "div",
  props: { style: { display: "flex", ...style }, children },
})

/**
 * One tenth: its bar, and below it a square, since the first bars are almost flat. The square of
 * the marked one has its number, for whoever cannot tell the red from the grey.
 */
const column = (wealth: number, tenth: number, isThis: boolean) =>
  box({ flexDirection: "column", justifyContent: "flex-end", height: "100%" }, [
    box({
      width: 44,
      height: Math.max(2, Math.round((wealth / Math.max(...WEALTH)) * TALLEST)),
      marginBottom: 10,
      backgroundColor: isThis ? RED : OTHER,
    }),
    box(
      {
        width: 44,
        height: 44,
        backgroundColor: isThis ? RED : OTHER,
        alignItems: "center",
        justifyContent: "center",
        fontSize: 32,
        fontWeight: 700,
        color: "#ffffff",
      },
      isThis ? String(tenth) : "",
    ),
  ])

export function layout(tenth: number): SatoriNode {
  return box(
    {
      width: "100%",
      height: "100%",
      boxSizing: "border-box",
      padding: "44px 48px 36px 52px",
      justifyContent: "space-between",
      backgroundColor: PAPER,
      fontFamily: "Inter",
      color: INK,
    },
    [
      box({ flexDirection: "column", justifyContent: "center", width: 575 }, [
        box({ fontSize: 38, color: SOFT }, "By wealth, this household is in"),
        box(
          {
            fontFamily: "Playfair Display",
            fontSize: tenthName(tenth).length > 13 ? 72 : 84,
            fontWeight: 700,
            lineHeight: 1.1,
            margin: "10px 0 22px",
            color: RED,
          },
          tenthName(tenth),
        ),
        box({ fontSize: 38, lineHeight: 1.3 }, tenthMeans(tenth)),
        box({ fontSize: 46, fontWeight: 700, marginTop: 26 }, "And yours?"),
        box({ fontSize: 34, color: SOFT, marginTop: 26 }, "Source: ONS survey, 2020 to 2022;"),
        box({ fontSize: 34, color: SOFT }, "accreditation suspended in 2025."),
        box({ fontSize: 34, color: SOFT }, "ONS will correct these figures."),
      ]),
      box({ flexDirection: "column", alignItems: "flex-end" }, [
        box(
          { flexGrow: 1, gap: 8 },
          WEALTH.map((wealth, i) => column(wealth, i + 1, i + 1 === tenth)),
        ),
        box({ fontSize: 26, color: SOFT, marginTop: 12 }, "The wealth of each tenth of households"),
      ]),
    ],
  ) as SatoriNode
}

export async function tenthPicture(tenth: number): Promise<Buffer> {
  const svg = await satori(layout(tenth), { width: WIDTH, height: HEIGHT, fonts })
  return encodePalettePng(new Resvg(svg).render().pixels, WIDTH, HEIGHT)
}
