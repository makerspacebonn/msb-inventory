// Large wide labels, like the PM270's 54 × 30 mm (PRINT-009): QR code on the
// left, ID and name next to it, the line logo across the bottom
import { type Bitmap, END_MARGIN } from "./bitmap"
import { ID_GLYPHS, LINE_LOGOS, NAME_GLYPHS } from "./labelAssets.gen"
import type { LabelContent } from "./labelBitmap"
import { drawQr, type QrMatrix } from "./labelQr"
import {
  drawLine,
  drawPicture,
  measure,
  type Picture,
  parseFont,
  parsePicture,
  wrapToWidth,
} from "./pixelFont"

const MIN_HEIGHT = 170
const SIDE_MARGIN = 8
// The PM270's start position varies a little (checked on paper 2026-12-03)
const TOP = END_MARGIN + 6
const LOGO_GAP = 10
// White space a scanner needs around the code, in modules (QR standard). On the
// left, the edge the printer can't reach (3 mm on the PM270) adds to the margin
const QR_QUIET_MODULES = 4
const QR_MAX_SHARE = 0.4

const ID_FONT = parseFont(ID_GLYPHS)
const NAME_FONT = parseFont(NAME_GLYPHS)
/** From the top of a line to the top of its digits and capitals */
const ID_CAP_TOP = ID_FONT.get("1")?.y ?? 0
const ID_CAP_HEIGHT = ID_FONT.get("1")?.picture.height ?? 0
const NAME_CAP_TOP = NAME_FONT.get("H")?.y ?? 0
const NAME_LINE_HEIGHT = 28
/** From the top of its capitals to the end of a "g" */
const NAME_INK_HEIGHT = 24
const ID_TO_NAME = 16

const LOGOS: readonly Picture[] = LINE_LOGOS.map((line) => {
  const [width, hex = ""] = line.split(" ")
  return parsePicture(Number(width), hex)
})

export const isTallLabel = (height: number) => height >= MIN_HEIGHT

/** Room for the QR code at 1 px per module and a four-digit ID next to it */
export const fitsTallLabel = (qr: QrMatrix, width: number) =>
  width >=
  2 * SIDE_MARGIN + qr.size + QR_QUIET_MODULES + measure(NAME_FONT, "0000")

/** Draws the largest logo that fits; returns where the space above it ends */
function drawLineLogo(bmp: Bitmap): number {
  const bottom = bmp.height - END_MARGIN
  const logo = LOGOS.find(({ width }) => width + 2 * SIDE_MARGIN <= bmp.width)
  if (!logo) return bottom
  const y = bottom - logo.height
  drawPicture(bmp, logo, Math.trunc((bmp.width - logo.width) / 2), y)
  return y - LOGO_GAP
}

export function renderTallLabel(
  bmp: Bitmap,
  qr: QrMatrix,
  content: LabelContent,
) {
  const bottom = drawLineLogo(bmp)

  // Whole dots per module, so every edge falls on a dot of the print head
  const qrScale = Math.max(
    1,
    Math.min(
      Math.floor((bottom - TOP) / qr.size),
      Math.floor((bmp.width * QR_MAX_SHARE) / qr.size),
    ),
  )
  drawQr(bmp, qr, SIDE_MARGIN, TOP, qrScale)

  const textX = SIDE_MARGIN + (qr.size + QR_QUIET_MODULES) * qrScale
  const textWidth = bmp.width - SIDE_MARGIN - textX
  if (measure(ID_FONT, content.id) <= textWidth)
    drawLine(bmp, ID_FONT, content.id, textX, TOP - ID_CAP_TOP)
  else drawLine(bmp, NAME_FONT, content.id, textX, TOP - NAME_CAP_TOP)

  const nameTop = TOP + ID_CAP_HEIGHT + ID_TO_NAME
  const maxLines =
    Math.floor((bottom - nameTop - NAME_INK_HEIGHT) / NAME_LINE_HEIGHT) + 1
  wrapToWidth(NAME_FONT, content.name, textWidth, maxLines).forEach(
    (line, i) => {
      const y = nameTop - NAME_CAP_TOP + i * NAME_LINE_HEIGHT
      drawLine(bmp, NAME_FONT, line, textX, y)
    },
  )
}
