// Text and pictures drawn as pixels ahead of time (labelAssets.gen.ts), so
// the browser's preview and the server's print are the same
import type { Bitmap } from "./bitmap"

export type Picture = {
  width: number
  height: number
  /** Rows top to bottom, padded to full bytes, 1 bits are black */
  bytes: Uint8Array
}

type Glyph = { advance: number; x: number; y: number; picture: Picture }
export type PixelFont = ReadonlyMap<string, Glyph>

const ELLIPSIS = "…"
const UNKNOWN = "?"

export function parsePicture(width: number, hex: string): Picture {
  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (byte) =>
    Number.parseInt(byte, 16),
  )
  const bytesPerRow = Math.ceil(width / 8)
  return { width, height: width ? bytes.length / bytesPerRow : 0, bytes }
}

/** Each line: code point (hex), advance, x, y, width, pixels (hex) */
export function parseFont(lines: readonly string[]): PixelFont {
  return new Map(
    lines.map((line) => {
      const [code = "", advance, x, y, width, hex = ""] = line.split(" ")
      return [
        String.fromCodePoint(Number.parseInt(code, 16)),
        {
          advance: Number(advance),
          x: Number(x),
          y: Number(y),
          picture: parsePicture(Number(width), hex),
        },
      ]
    }),
  )
}

export function drawPicture(
  bmp: Bitmap,
  { width, height, bytes }: Picture,
  x: number,
  y: number,
) {
  const bytesPerRow = Math.ceil(width / 8)
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const byte = bytes[row * bytesPerRow + (col >> 3)] ?? 0
      if (byte & (0x80 >> (col & 7))) bmp.setBlack(x + col, y + row)
    }
}

// Decomposed umlauts (typed on a Mac) are one glyph; characters the font
// lacks are printed as "?", so it shows that something is missing
function glyphsOf(font: PixelFont, text: string): Glyph[] {
  return [...text.normalize("NFC")].flatMap(
    (char) => font.get(char) ?? font.get(UNKNOWN) ?? [],
  )
}

export function measure(font: PixelFont, text: string): number {
  return glyphsOf(font, text).reduce((sum, { advance }) => sum + advance, 0)
}

export function drawLine(
  bmp: Bitmap,
  font: PixelFont,
  text: string,
  x: number,
  y: number,
) {
  let penX = x
  for (const glyph of glyphsOf(font, text)) {
    drawPicture(bmp, glyph.picture, penX + glyph.x, y + glyph.y)
    penX += glyph.advance
  }
}

/** As many characters from the start as fit the width, at least one */
function fittingStart(font: PixelFont, text: string, width: number): string {
  const chars = [...text]
  let count = chars.length
  while (count > 1 && measure(font, chars.slice(0, count).join("")) > width)
    count--
  return chars.slice(0, count).join("")
}

function withEllipsis(font: PixelFont, line: string, width: number): string {
  const room = width - measure(font, ELLIPSIS)
  return fittingStart(font, line, room).trimEnd() + ELLIPSIS
}

/**
 * Breaks between words, and within a word only if it is wider than a line.
 * Text beyond maxLines ends the last line with "…".
 */
export function wrapToWidth(
  font: PixelFont,
  text: string,
  width: number,
  maxLines: number,
): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.normalize("NFC").split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (measure(font, longer) <= width) {
      line = longer
      continue
    }
    if (line) lines.push(line)
    line = word
    while (measure(font, line) > width && [...line].length > 1) {
      const start = fittingStart(font, line, width)
      lines.push(start)
      line = line.slice(start.length)
    }
  }
  if (line) lines.push(line)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  const last = kept.pop()
  return last === undefined ? [] : [...kept, withEllipsis(font, last, width)]
}
