/**
 * The fonts of every share picture. The sources are pinned and the TTF files are committed, so
 * drawing a picture does not depend on the network or on a CDN alias that can change.
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const FONTS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "fonts")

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

export interface OgFont {
  name: string
  data: ArrayBuffer
  weight: 400 | 700
  style: "normal"
}

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer
}

/** Load the committed font files in the form satori takes. */
export function loadFonts(): OgFont[] {
  const missing = FONT_FILES.filter((font) => !existsSync(join(FONTS_DIR, font.filename)))
  if (missing.length > 0) {
    throw new Error(
      `Missing font files in ${FONTS_DIR}: ${missing.map((font) => font.filename).join(", ")}. ` +
        "Restore the committed fonts first.",
    )
  }
  return FONT_FILES.map(({ name, filename, weight, style }) => ({
    name,
    data: toArrayBuffer(readFileSync(join(FONTS_DIR, filename))),
    weight,
    style,
  }))
}
