/**
 * A PNG with at most 256 colours. The renderer writes full colour, which for the flat pictures of
 * scripts/council-picture.ts is about four times as large.
 */
import { crc32, deflateSync } from "node:zlib"

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** @param pixels opaque RGBA, four bytes a pixel */
export function encodePalettePng(pixels: Uint8Array, width: number, height: number): Buffer {
  // Sixteen steps a channel. Each palette entry is the first real colour of its step, so a flat
  // area keeps its exact colour as long as it comes before the edges blended from it.
  const index = new Map<number, number>()
  const palette: number[] = []
  const rows = Buffer.alloc((width + 1) * height)
  for (let y = 0, from = 0, to = 0; y < height; y++) {
    to++ // The row's filter byte: none.
    for (let x = 0; x < width; x++, from += 4) {
      const [r, g, b] = [pixels[from], pixels[from + 1], pixels[from + 2]]
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
      let entry = index.get(key)
      if (entry === undefined) {
        entry = index.size
        if (entry === 256) throw new Error("More than 256 colours: draw it in full colour.")
        index.set(key, entry)
        palette.push(r, g, b)
      }
      rows[to++] = entry
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bits a pixel
  header[9] = 3 // palette
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("PLTE", Uint8Array.from(palette)),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ])
}
