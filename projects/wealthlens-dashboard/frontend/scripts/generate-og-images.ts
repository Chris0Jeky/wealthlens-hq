/**
 * OG Image Generator for WealthLens UK
 *
 * Generates 1200x630 PNG Open Graph images for each chart page using
 * satori (HTML-to-SVG) and @resvg/resvg-js (SVG-to-PNG).
 *
 * Design: Broadsheet newspaper style with:
 * - Paper texture background (#faf9f6)
 * - Serif headline
 * - Red accent rule (#c00)
 * - Source citation and access date
 * - WealthLens UK branding footer
 *
 * Usage: npx tsx scripts/generate-og-images.ts
 *
 * Output: public/og/<chart-slug>.png, public/og/<question-slug>.png, public/og/night-map.png,
 * public/og/og-default.png, and src/assets/night-map.png for the front page
 */

import satori from "satori"
import { Resvg } from "@resvg/resvg-js"
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs"
import { resolve, join, dirname } from "path"
import { fileURLToPath } from "url"
import { OG_METADATA, type OgMetadataEntry } from "../src/constants/ogMetadata"
import { MINUTE_QUESTIONS, type MinuteQuestion } from "../src/config/questions"
import { VALID_CHART_NAMES } from "../src/constants/charts"
import { SITE_URL } from "../src/constants/site"
import { COUNCILS, countIn, FIRST, LAST, lightOf, MAP, MAP_CREDIT } from "../src/utils/nightMap"

// --- Configuration ---

type SatoriNode = Parameters<typeof satori>[0]

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

/** The address printed on every picture: the one people can actually open. */
const SITE_ADDRESS = SITE_URL.replace(/^https?:\/\//, "")

const WIDTH = 1200
const HEIGHT = 630
const OUTPUT_DIR = resolve(__dirname, "../public/og")
const FONTS_DIR = resolve(__dirname, "fonts")
const DRAWINGS_DIR = resolve(__dirname, "../src/assets/questions")

// Colors matching broadsheet newspaper design
const COLORS = {
  background: "#faf9f6",
  headline: "#1a1a1a",
  subtitle: "#333333",
  source: "#666666",
  accent: "#cc0000",
  footer: "#555555",
  footerBg: "#f0eeeb",
  questionPaper: "#f4efe6",
}

// --- Font loading ---

const FONT_FILES = [
  {
    name: "Inter",
    filename: "Inter-Regular.ttf",
    weight: 400,
    style: "normal",
    source: "@fontsource/inter@5.2.8 latin-400-normal.ttf",
  },
  {
    name: "Inter",
    filename: "Inter-Bold.ttf",
    weight: 700,
    style: "normal",
    source: "@fontsource/inter@5.2.8 latin-700-normal.ttf",
  },
  {
    name: "Playfair Display",
    filename: "PlayfairDisplay-Bold.ttf",
    weight: 700,
    style: "normal",
    source: "@fontsource/playfair-display@5.2.8 latin-700-normal.ttf",
  },
] as const

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer
}

/**
 * Load vendored font files for satori.
 *
 * Font sources are pinned in FONT_FILES and the TTF files are committed so OG
 * generation does not depend on outbound network access or mutable CDN aliases.
 */
async function loadFonts(): Promise<
  Array<{ name: string; data: ArrayBuffer; weight: number; style: string }>
> {
  const missingFonts = FONT_FILES.filter((font) => !existsSync(join(FONTS_DIR, font.filename)))
  if (missingFonts.length > 0) {
    const missing = missingFonts.map((font) => font.filename).join(", ")
    throw new Error(
      `Missing vendored OG font files in ${FONTS_DIR}: ${missing}. ` +
        "Restore the committed fonts before running generate:og.",
    )
  }

  return FONT_FILES.map((font) => ({
    name: font.name,
    data: toArrayBuffer(readFileSync(join(FONTS_DIR, font.filename))),
    weight: font.weight,
    style: font.style,
  }))
}

// --- Image generation ---

/**
 * Build the satori-compatible JSX structure for a chart OG image.
 * Satori uses a subset of CSS Flexbox for layout.
 */
function buildChartLayout(metadata: OgMetadataEntry): SatoriNode {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.background,
        padding: "0",
      },
      children: [
        // Main content area
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexDirection: "column",
              flex: "1",
              padding: "60px 70px 30px 70px",
              justifyContent: "center",
            },
            children: [
              // Red accent line at top
              {
                type: "div",
                props: {
                  style: {
                    width: "80px",
                    height: "4px",
                    backgroundColor: COLORS.accent,
                    marginBottom: "30px",
                  },
                },
              },
              // Headline
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Playfair Display",
                    fontSize: "52px",
                    fontWeight: 700,
                    color: COLORS.headline,
                    lineHeight: "1.2",
                    marginBottom: "20px",
                  },
                  children: metadata.title,
                },
              },
              // Subtitle / key stat
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "26px",
                    fontWeight: 400,
                    color: COLORS.subtitle,
                    lineHeight: "1.4",
                    marginBottom: "24px",
                  },
                  children: metadata.subtitle,
                },
              },
              // Source citation
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "16px",
                    fontWeight: 400,
                    color: COLORS.source,
                    lineHeight: "1.4",
                  },
                  children: `Source: ${metadata.source} (accessed ${metadata.sourceAccessDate})`,
                },
              },
            ],
          },
        },
        // Footer strip
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: COLORS.footerBg,
              padding: "20px 70px",
              borderTop: `1px solid #ddd`,
            },
            children: [
              // Brand name
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "18px",
                    fontWeight: 700,
                    color: COLORS.footer,
                  },
                  children: "WealthLens UK",
                },
              },
              // Tagline
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "16px",
                    fontWeight: 400,
                    color: COLORS.footer,
                  },
                  children: `${SITE_ADDRESS} · Open-source · Source-backed data`,
                },
              },
            ],
          },
        },
      ],
    },
  } as SatoriNode
}

/**
 * Build the picture for a one-minute question: the question on the left, its drawing on the right.
 */
function buildQuestionLayout({ slug, question, task }: MinuteQuestion): SatoriNode {
  const drawing = readFileSync(join(DRAWINGS_DIR, `${slug}.svg`)).toString("base64")
  const text = (style: Record<string, string | number>, children: string) => ({
    type: "div",
    props: { style, children },
  })
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.questionPaper,
      },
      children: [
        {
          type: "div",
          props: {
            style: { display: "flex", flex: "1", alignItems: "center", padding: "0 50px 0 70px" },
            children: [
              {
                type: "div",
                props: {
                  style: { display: "flex", flexDirection: "column", width: "540px" },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          width: "80px",
                          height: "4px",
                          backgroundColor: COLORS.accent,
                          marginBottom: "28px",
                        },
                      },
                    },
                    text(
                      {
                        fontFamily: "Playfair Display",
                        fontSize: "52px",
                        fontWeight: 700,
                        color: COLORS.headline,
                        lineHeight: "1.18",
                        marginBottom: "26px",
                      },
                      question,
                    ),
                    text({ fontFamily: "Inter", fontSize: "26px", color: COLORS.subtitle }, task),
                  ],
                },
              },
              {
                type: "img",
                props: {
                  src: `data:image/svg+xml;base64,${drawing}`,
                  width: 500,
                  height: 375,
                  style: { marginLeft: "40px" },
                },
              },
            ],
          },
        },
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              justifyContent: "space-between",
              backgroundColor: COLORS.footerBg,
              padding: "20px 70px",
              borderTop: "1px solid #ddd",
              fontFamily: "Inter",
              color: COLORS.footer,
            },
            children: [
              text({ fontSize: "18px", fontWeight: 700 }, "WealthLens UK"),
              text({ fontSize: "16px" }, SITE_ADDRESS),
            ],
          },
        },
      ],
    },
  } as SatoriNode
}

/** The night map of one year, in the colours of NightMapView, as an image for satori. */
function nightMapImage(year: number, height: number): SatoriNode {
  const fills = { lit: "#ffcb52", dark: "#453f36", none: "url(#hatch)" }
  const councils = COUNCILS.map(
    (council) => `<path d="${council.path}" fill="${fills[lightOf(council, year)]}"/>`,
  ).join("")
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP.width} ${MAP.height}">` +
    '<defs><pattern id="hatch" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
    '<path d="M0 0V26" stroke="#857c6e" stroke-width="9"/></pattern></defs>' +
    `<g stroke="${NIGHT}" stroke-width="5">${councils}</g></svg>`
  return {
    type: "img",
    props: {
      src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      width: Math.round((height * MAP.width) / MAP.height),
      height,
    },
  } as SatoriNode
}

const NIGHT = "#0e0d0b"

/** The first and the latest year side by side, with the year above each map. */
function nightMapPair(height: number): SatoriNode[] {
  return [FIRST, LAST].map(
    (year) =>
      ({
        type: "div",
        props: {
          style: { display: "flex", flexDirection: "column", position: "relative" },
          children: [
            nightMapImage(year, height),
            {
              type: "div",
              props: {
                style: {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  fontFamily: "Playfair Display",
                  fontSize: `${Math.round(height / 9)}px`,
                  fontWeight: 700,
                  color: "#f4efe6",
                },
                children: String(year),
              },
            },
          ],
        },
      }) as SatoriNode,
  )
}

/** The front page's picture of the night map: the two maps and nothing else. */
const buildNightMapPicture = (): SatoriNode =>
  ({
    type: "div",
    props: {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-evenly",
        width: "100%",
        height: "100%",
        backgroundColor: NIGHT,
      },
      children: nightMapPair(610),
    },
  }) as SatoriNode

/** The night map's share picture: the two maps, and what a light is. */
function buildNightMapLayout(): SatoriNode {
  const line = (style: Record<string, string | number>, children: string) => ({
    type: "div",
    props: { style, children },
  })
  const lit = (year: number) => `${year}: ${countIn(year).lit} of ${countIn(year).known} lit`
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        padding: "0 32px 0 56px",
        backgroundColor: NIGHT,
        fontFamily: "Inter",
        color: "#f4efe6",
      },
      children: [
        {
          type: "div",
          props: {
            style: { display: "flex", flexDirection: "column", width: "310px", flexShrink: 0 },
            children: [
              line(
                {
                  fontFamily: "Playfair Display",
                  fontSize: "38px",
                  fontWeight: 700,
                  lineHeight: "1.2",
                  marginBottom: "24px",
                },
                "Every light is a place where a typical home cost less than five years' pay",
              ),
              line({ fontSize: "24px", color: "#ffcb52", marginBottom: "6px" }, lit(FIRST)),
              line({ fontSize: "24px", color: "#ffcb52", marginBottom: "24px" }, lit(LAST)),
              line(
                { fontSize: "16px", color: "#b9b1a4", marginBottom: "4px" },
                "Source: ONS. Hatched: no figure",
              ),
              line({ fontSize: "16px", color: "#b9b1a4", marginBottom: "18px" }, SITE_ADDRESS),
              line({ fontSize: "12px", color: "#b9b1a4" }, MAP_CREDIT),
            ],
          },
        },
        {
          type: "div",
          props: { style: { display: "flex", gap: "16px" }, children: nightMapPair(440) },
        },
      ],
    },
  } as SatoriNode
}

/**
 * Build layout for the default OG image (non-chart pages).
 */
function buildDefaultLayout(): SatoriNode {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.background,
        padding: "0",
      },
      children: [
        // Main content area
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexDirection: "column",
              flex: "1",
              padding: "60px 70px 30px 70px",
              justifyContent: "center",
              alignItems: "center",
            },
            children: [
              // Red accent line
              {
                type: "div",
                props: {
                  style: {
                    width: "80px",
                    height: "4px",
                    backgroundColor: COLORS.accent,
                    marginBottom: "40px",
                  },
                },
              },
              // Brand name large
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Playfair Display",
                    fontSize: "64px",
                    fontWeight: 700,
                    color: COLORS.headline,
                    lineHeight: "1.2",
                    marginBottom: "24px",
                    textAlign: "center",
                  },
                  children: "WealthLens UK",
                },
              },
              // Mission statement
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "28px",
                    fontWeight: 400,
                    color: COLORS.subtitle,
                    lineHeight: "1.5",
                    textAlign: "center",
                    maxWidth: "800px",
                  },
                  children:
                    "Making UK wealth inequality data accessible, interactive, and impossible to ignore.",
                },
              },
            ],
          },
        },
        // Footer strip
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: COLORS.footerBg,
              padding: "20px 70px",
              borderTop: `1px solid #ddd`,
            },
            children: [
              {
                type: "div",
                props: {
                  style: {
                    fontFamily: "Inter",
                    fontSize: "18px",
                    fontWeight: 400,
                    color: COLORS.footer,
                  },
                  children: `${SITE_ADDRESS} · Open-source · Source-backed data`,
                },
              },
            ],
          },
        },
      ],
    },
  } as SatoriNode
}

/**
 * Render a satori layout to a PNG buffer.
 */
async function renderToPng(
  layout: SatoriNode,
  fonts: Awaited<ReturnType<typeof loadFonts>>,
  height = HEIGHT,
): Promise<Buffer> {
  const svg = await satori(layout, {
    width: WIDTH,
    height,
    fonts: fonts.map((f) => ({
      name: f.name,
      data: f.data,
      weight: f.weight as 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900,
      style: f.style as "normal" | "italic",
    })),
  })

  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: WIDTH },
  })
  const pngData = resvg.render()
  return Buffer.from(pngData.asPng())
}

// --- Main ---

async function main() {
  console.log("=== WealthLens OG Image Generator ===\n")

  // Ensure output directory exists
  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  // Load fonts
  console.log("Loading fonts...")
  const fonts = await loadFonts()
  console.log("Fonts loaded.\n")

  let generated = 0

  // Generate images for each chart
  for (const chartName of VALID_CHART_NAMES) {
    const metadata = OG_METADATA[chartName]
    if (!metadata) {
      console.warn(`WARNING: No OG metadata for chart "${chartName}" - skipping`)
      continue
    }

    const layout = buildChartLayout(metadata)
    const png = await renderToPng(layout, fonts)
    const outputPath = join(OUTPUT_DIR, `${chartName}.png`)
    writeFileSync(outputPath, png)

    const sizeKb = (png.length / 1024).toFixed(1)
    console.log(`  Generated: ${chartName}.png (${sizeKb} KB)`)
    generated++
  }

  for (const entry of MINUTE_QUESTIONS) {
    const { slug } = entry
    const png = await renderToPng(buildQuestionLayout(entry), fonts)
    writeFileSync(join(OUTPUT_DIR, `${slug}.png`), png)
    console.log(`  Generated: ${slug}.png (${(png.length / 1024).toFixed(1)} KB)`)
    generated++
  }

  const nightMap = await renderToPng(buildNightMapLayout(), fonts)
  writeFileSync(join(OUTPUT_DIR, "night-map.png"), nightMap)
  console.log(`  Generated: night-map.png (${(nightMap.length / 1024).toFixed(1)} KB)`)
  generated++
  const picture = await renderToPng(buildNightMapPicture(), fonts, 760)
  writeFileSync(resolve(__dirname, "../src/assets/night-map.png"), picture)
  console.log(`  Generated: src/assets/night-map.png (${(picture.length / 1024).toFixed(1)} KB)`)

  // Generate default OG image
  const defaultLayout = buildDefaultLayout()
  const defaultPng = await renderToPng(defaultLayout, fonts)
  const defaultOutputPath = join(OUTPUT_DIR, "og-default.png")
  writeFileSync(defaultOutputPath, defaultPng)

  const defaultSizeKb = (defaultPng.length / 1024).toFixed(1)
  console.log(`  Generated: og-default.png (${defaultSizeKb} KB)`)
  generated++

  console.log(`\nDone! Generated ${generated} OG images in ${OUTPUT_DIR}`)
}

main().catch((error) => {
  console.error("Error generating OG images:", error)
  process.exit(1)
})
