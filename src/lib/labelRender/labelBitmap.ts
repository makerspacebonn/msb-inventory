// Renders a label (QR code, ID, name, logo) as the 1-bit bitmap the label
// printer prints: rows top to bottom, widthPx/8 bytes per row, the most
// significant bit is the leftmost pixel, bit 0 = black, 1 = white.
// Pure and deterministic, so the browser preview and the printed label are
// the same pixels. Protocol: LabelPrinter-esp/MQTT_PROTOCOL.md (bitmap job)
import QRCode, { type QRCodeSegment } from "qrcode"
import { GLYPH_HEIGHT, GLYPH_WIDTH, glyph } from "./font5x7"
import { MSB_LOGO } from "./msbLogo"

export type LabelContent = {
  /** The link the QR code opens */
  link: string
  /** Printed large, e.g. "1259" */
  id: string
  name: string
}

export type LabelBitmap = {
  widthPx: number
  heightPx: number
  /** heightPx rows of widthPx/8 bytes, 0 bits are black */
  data: Uint8Array
}

export type RenderResult =
  | { ok: true; bitmap: LabelBitmap }
  | { ok: false; reason: "unsupported_size" | "link_too_long" }

// The ends of the label (first and last rows) don't print reliably; the
// firmware keeps 10 px there (LabelPrinter-esp docs/reference, 2026-12-03)
const END_MARGIN = 10
const MAX_QR_SCALE = 3
const ELLIPSIS = ".."

class Bitmap {
  readonly bytesPerRow: number
  readonly data: Uint8Array

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.bytesPerRow = width / 8
    this.data = new Uint8Array(this.bytesPerRow * height).fill(0xff)
  }

  setBlack(x: number, y: number) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return
    this.data[y * this.bytesPerRow + (x >> 3)] &= ~(0x80 >> (x & 7))
  }

  fillRect(x: number, y: number, w: number, h: number) {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) this.setBlack(x + dx, y + dy)
  }
}

// ---- QR code -------------------------------------------------------------

type QrMatrix = { size: number; isDark: (x: number, y: number) => boolean }

const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]*$/

// Same choices as the firmware's encoder (ricmoo/qrcode): one segment in the
// tightest mode for the whole text, ECC level M, the smallest version from 3
function makeQr(link: string): QrMatrix | null {
  const segment: QRCodeSegment = /^[0-9]*$/.test(link)
    ? { data: link, mode: "numeric" }
    : ALPHANUMERIC.test(link)
      ? { data: link, mode: "alphanumeric" }
      : // UTF-8 bytes, like the firmware, which encodes the raw string
        { data: new TextEncoder().encode(link), mode: "byte" }
  for (let version = 3; version <= 12; version++) {
    try {
      const qr = QRCode.create([segment], {
        version,
        errorCorrectionLevel: "M",
      })
      const { size, data } = qr.modules
      return { size, isDark: (x, y) => data[y * size + x] === 1 }
    } catch {
      // Doesn't fit this version, try the next one
    }
  }
  return null
}

function drawQr(
  bmp: Bitmap,
  qr: QrMatrix,
  x: number,
  y: number,
  scale: number,
) {
  for (let qy = 0; qy < qr.size; qy++)
    for (let qx = 0; qx < qr.size; qx++)
      if (qr.isDark(qx, qy))
        bmp.fillRect(x + qx * scale, y + qy * scale, scale, scale)
}

// ---- Text ------------------------------------------------------------------

const charAdvance = (scale: number) => (GLYPH_WIDTH + 1) * scale
const textWidth = (chars: number, scale: number) =>
  chars * charAdvance(scale) - scale
const textHeight = (scale: number) => GLYPH_HEIGHT * scale

function drawText(
  bmp: Bitmap,
  chars: string[],
  x: number,
  y: number,
  scale: number,
) {
  chars.forEach((char, i) => {
    const columns = glyph(char)
    for (let col = 0; col < GLYPH_WIDTH; col++)
      for (let row = 0; row < GLYPH_HEIGHT; row++)
        if (columns[col] & (1 << row))
          bmp.fillRect(
            x + i * charAdvance(scale) + col * scale,
            y + row * scale,
            scale,
            scale,
          )
  })
}

// Centred like the firmware: (width - textWidth) / 2, truncated, at least 0
function centreX(
  areaX: number,
  areaWidth: number,
  chars: number,
  scale: number,
) {
  return (
    areaX + Math.max(0, Math.trunc((areaWidth - textWidth(chars, scale)) / 2))
  )
}

// Breaks at the last space within a line, or hard at the line length. Text beyond maxLines ends the last line with "..".
export function wrapText(
  text: string,
  charsPerLine: number,
  maxLines: number,
): string[][] {
  const chars = [...text]
  const lines: string[][] = []
  let pos = 0
  while (pos < chars.length && lines.length < maxLines) {
    const start = pos
    let lastSpace = -1
    let count = 0
    while (pos < chars.length && count < charsPerLine) {
      if (chars[pos] === " ") lastSpace = pos
      pos++
      count++
    }
    if (chars[pos] === " ") {
      // The line ends right before a space: keep the whole last word (the
      // firmware breaks at the space before it instead)
      lines.push(chars.slice(start, pos))
    } else if (pos < chars.length && lastSpace > start) {
      pos = lastSpace + 1
      lines.push(chars.slice(start, lastSpace))
    } else {
      lines.push(chars.slice(start, pos))
    }
    while (chars[pos] === " ") pos++
  }
  if (pos < chars.length && lines.length > 0) {
    const last = lines[lines.length - 1]
    const keep = Math.min(last.length, charsPerLine - ELLIPSIS.length)
    lines[lines.length - 1] = [...last.slice(0, keep), ...ELLIPSIS]
  }
  return lines
}

function drawLogo(bmp: Bitmap, x: number, y: number) {
  MSB_LOGO.forEach((row, ly) => {
    for (let lx = 0; lx < row.length; lx++)
      if (row[lx] === "#") bmp.setBlack(x + lx, y + ly)
  })
}

const LOGO_SIZE = MSB_LOGO.length

// ---- Layouts -----------------------------------------------------------------

// Narrow labels (P21, 96 × 284): the firmware's layout, top to bottom
// QR code, ID (2×), name (wrapped), logo if it fits
function renderPortrait(bmp: Bitmap, qr: QrMatrix, content: LabelContent) {
  const { width, height } = bmp
  const NAME_LINE_HEIGHT = 9
  const MAX_NAME_LINES = 10

  const qrScale = Math.min(MAX_QR_SCALE, Math.floor(width / qr.size))
  const qrPx = qr.size * qrScale
  const qrY = END_MARGIN
  drawQr(bmp, qr, Math.trunc((width - qrPx) / 2), qrY, qrScale)

  const idChars = [...content.id]
  const idY = qrY + qrPx + 10
  drawText(bmp, idChars, centreX(0, width, idChars.length, 2), idY, 2)

  const nameY = idY + textHeight(2) + 8
  const roomForLines =
    Math.floor(
      (height - END_MARGIN - nameY - GLYPH_HEIGHT) / NAME_LINE_HEIGHT,
    ) + 1
  const lines = wrapText(
    content.name,
    Math.floor(width / charAdvance(1)),
    Math.min(MAX_NAME_LINES, roomForLines),
  )
  lines.forEach((line, i) => {
    drawText(
      bmp,
      line,
      centreX(0, width, line.length, 1),
      nameY + i * NAME_LINE_HEIGHT,
      1,
    )
  })

  const logoY = nameY + lines.length * NAME_LINE_HEIGHT + 10
  // The firmware only checks the label's end; keep the end margin free too
  if (logoY + LOGO_SIZE <= height - END_MARGIN) {
    drawLogo(bmp, Math.trunc((width - LOGO_SIZE) / 2), logoY)
  }
}

// Wide labels (PM270): QR code on the left, ID and name next to it, logo on
// the right. Sizes follow the label height: a low strip (384 × 88) gets small
// text and the logo beside it, a tall label (384 × 240) larger text and
// the logo in the bottom corner
const SIDE_MARGIN = 8
const GAP = 12
const TALL_INNER_HEIGHT = 150

function landscapeScales(innerHeight: number) {
  const tall = innerHeight >= TALL_INNER_HEIGHT
  return { tall, id: tall ? 4 : 3, name: tall ? 3 : 2 }
}

function renderLandscape(bmp: Bitmap, qr: QrMatrix, content: LabelContent) {
  const { width, height } = bmp
  const innerHeight = height - 2 * END_MARGIN
  const scales = landscapeScales(innerHeight)
  const nameLineHeight = textHeight(scales.name) + 4

  // As large as the height allows, but at most about a third of the width
  const qrScale = Math.max(
    1,
    Math.min(
      Math.floor(innerHeight / qr.size),
      Math.floor((width * 0.35) / qr.size),
    ),
  )
  const qrPx = qr.size * qrScale
  drawQr(
    bmp,
    qr,
    SIDE_MARGIN,
    END_MARGIN + Math.trunc((innerHeight - qrPx) / 2),
    qrScale,
  )

  const textX = SIDE_MARGIN + qrPx + GAP
  let textRight = width - SIDE_MARGIN
  let textBottom = height - END_MARGIN
  const logoX = width - SIDE_MARGIN - LOGO_SIZE
  if (scales.tall) {
    textBottom -= LOGO_SIZE + 6
    drawLogo(bmp, logoX, height - END_MARGIN - LOGO_SIZE)
  } else if (innerHeight >= LOGO_SIZE) {
    textRight -= LOGO_SIZE + GAP
    drawLogo(bmp, logoX, END_MARGIN + Math.trunc((innerHeight - LOGO_SIZE) / 2))
  }
  const charsPerLine = (scale: number) =>
    Math.floor((textRight - textX + scale) / charAdvance(scale))

  const idChars = [...content.id].slice(0, charsPerLine(scales.id))
  drawText(bmp, idChars, textX, END_MARGIN, scales.id)

  const nameY = END_MARGIN + textHeight(scales.id) + 2 * scales.id
  const roomForLines =
    Math.floor(
      (textBottom - nameY - textHeight(scales.name)) / nameLineHeight,
    ) + 1
  wrapText(content.name, charsPerLine(scales.name), roomForLines).forEach(
    (line, i) => {
      drawText(bmp, line, textX, nameY + i * nameLineHeight, scales.name)
    },
  )
}

export function renderLabel(
  content: LabelContent,
  size: { widthPx: number; heightPx: number },
): RenderResult {
  const { widthPx, heightPx } = size
  if (
    !Number.isInteger(widthPx) ||
    !Number.isInteger(heightPx) ||
    widthPx <= 0 ||
    widthPx % 8 !== 0 ||
    heightPx <= 2 * END_MARGIN
  ) {
    return { ok: false, reason: "unsupported_size" }
  }

  const qr = makeQr(content.link)
  if (!qr) return { ok: false, reason: "link_too_long" }

  const bmp = new Bitmap(widthPx, heightPx)
  const portrait = widthPx < heightPx
  if (portrait) {
    // QR at 1 px per module at least, and room for ID and one name line
    const minHeight =
      END_MARGIN + qr.size + 10 + textHeight(2) + 8 + GLYPH_HEIGHT + END_MARGIN
    if (widthPx < qr.size || heightPx < minHeight)
      return { ok: false, reason: "unsupported_size" }
    renderPortrait(bmp, qr, content)
  } else {
    // QR at 1 px per module at least, and room for the ID and one name line
    const scales = landscapeScales(heightPx - 2 * END_MARGIN)
    const minTextHeight =
      textHeight(scales.id) + 2 * scales.id + textHeight(scales.name)
    if (
      heightPx - 2 * END_MARGIN < Math.max(qr.size, minTextHeight) ||
      widthPx < qr.size + 2 * SIDE_MARGIN + GAP + textWidth(4, scales.id)
    )
      return { ok: false, reason: "unsupported_size" }
    renderLandscape(bmp, qr, content)
  }
  return { ok: true, bitmap: { widthPx, heightPx, data: bmp.data } }
}
