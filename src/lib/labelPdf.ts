import {
  fitLabelText,
  fitLabelTextWithPath,
  fitPathText,
  type LabelLayout,
  type LabelTemplate,
  labelRect,
  labelsPerSheet,
  layoutLabel,
  type MeasureText,
  maxFontSizesFor,
  placeLabels,
  type Rect,
  type TextLine,
  textLineHeight,
} from "./labelSheets"

export type SheetLabel = {
  /** Link the QR code opens */
  url: string
  name: string
  /** Parent location names for location labels, otherwise null */
  path: string[] | null
}

export type LabelPdfOptions = {
  template: LabelTemplate
  labels: SheetLabel[]
  /** First free label on the first sheet */
  startIndex: number
  /** Shifts everything, to correct a printer's offset (mm) */
  offset?: { x: number; y: number }
  /** Draws the outline of every label, for checking the alignment */
  outlines?: boolean
  /**
   * Numbers the outlined labels and marks label 1 with "oben", so a test
   * print shows which way round the sheet goes into the printer
   */
  numbered?: boolean
}

// Empty modules around the QR code; scanners need some quiet zone, and
// the label's own margin adds to it
const QUIET_ZONE_MODULES = 1

/**
 * Creates a PDF with the labels placed on the sheet positions. The PDF
 * libraries are loaded on demand, as only the label page needs them.
 */
export async function createLabelSheetPdf({
  template,
  labels,
  startIndex,
  offset = { x: 0, y: 0 },
  outlines = false,
  numbered = false,
}: LabelPdfOptions): Promise<Blob> {
  const [{ jsPDF }, QRCode] = await Promise.all([
    import("jspdf"),
    import("qrcode"),
  ])
  const doc = new jsPDF({
    unit: "mm",
    format: [template.pageWidth, template.pageHeight],
    orientation:
      template.pageWidth > template.pageHeight ? "landscape" : "portrait",
  })
  const measure = measureWith(doc)
  const slots = placeLabels(labels.length, startIndex, template)
  const sheetCount = Math.max(1, (slots.at(-1)?.sheet ?? 0) + 1)

  for (let sheet = 0; sheet < sheetCount; sheet++) {
    if (sheet > 0) doc.addPage()
    if (outlines) drawOutlines(doc, template, offset, numbered)
    labels.forEach((label, i) => {
      const slot = slots[i]
      if (slot?.sheet !== sheet) return
      const rect = labelRect(template, slot.index)
      const qr = QRCode.create(label.url, { errorCorrectionLevel: "M" })
      drawLabel(doc, label, rect, offset, qr.modules, measure)
    })
  }

  return doc.output("blob")
}

/** Measures text in the PDF's font; leaves that font set on the document */
function measureWith(doc: PdfDoc): MeasureText {
  return (text, fontSize, bold) => {
    doc.setFont("helvetica", bold ? "bold" : "normal")
    doc.setFontSize(fontSize)
    return doc.getTextWidth(text)
  }
}

/** Outlines every label of the sheet, numbered if asked for */
function drawOutlines(
  doc: PdfDoc,
  template: LabelTemplate,
  offset: Offset,
  numbered: boolean,
) {
  doc.setDrawColor(170)
  doc.setLineWidth(0.2)
  for (let index = 0; index < labelsPerSheet(template); index++) {
    const rect = labelRect(template, index)
    doc.rect(rect.x + offset.x, rect.y + offset.y, rect.width, rect.height)
    if (numbered) drawLabelNumber(doc, rect, offset, index)
  }
}

/** Draws one label: its QR code and the texts beside or above it */
function drawLabel(
  doc: PdfDoc,
  label: SheetLabel,
  rect: Rect,
  offset: Offset,
  qr: QrModules,
  measure: MeasureText,
) {
  const origin = { x: rect.x + offset.x, y: rect.y + offset.y }
  const layout = layoutLabel(rect.width, rect.height)
  drawQrCode(doc, qr, {
    x: origin.x + layout.qr.x,
    y: origin.y + layout.qr.y,
    size: layout.qr.size,
  })
  for (const block of labelTextBlocks(label, layout, rect.height, measure)) {
    drawTextLines(doc, block, origin)
  }
}

/** QR code as vector rectangles, so it stays sharp at any size */
function drawQrCode(doc: PdfDoc, qr: QrModules, box: QrBox) {
  doc.setFillColor(0, 0, 0)
  for (const rect of qrModuleRects(qr, box)) {
    doc.rect(rect.x, rect.y, rect.width, rect.height, "F")
  }
}

/** Draws a block of lines, relative to the label's top left corner */
function drawTextLines(doc: PdfDoc, block: TextBlock, origin: Point) {
  doc.setTextColor(0, 0, 0)
  for (const { line, x, y } of placeTextLines(block, origin)) {
    doc.setFont("helvetica", line.bold ? "bold" : "normal")
    doc.setFontSize(line.fontSize)
    doc.text(line.text, x, y, { baseline: "top" })
  }
}

type Offset = { x: number; y: number }
type Point = { x: number; y: number }
/** Square area of the QR code including its quiet zone */
export type QrBox = { x: number; y: number; size: number }
/** The dark and light modules of a QR code (qrcode's BitMatrix) */
export type QrModules = {
  size: number
  get: (row: number, col: number) => number | boolean
}

/**
 * The QR code's dark modules as rectangles inside the box, leaving the
 * quiet zone free. Each run of dark modules in a row becomes one rectangle.
 */
export function qrModuleRects(qr: QrModules, box: QrBox): Rect[] {
  const count = qr.size
  const module = box.size / (count + 2 * QUIET_ZONE_MODULES)
  const qrX = box.x + QUIET_ZONE_MODULES * module
  const qrY = box.y + QUIET_ZONE_MODULES * module
  const rects: Rect[] = []
  for (let row = 0; row < count; row++) {
    let col = 0
    while (col < count) {
      if (!qr.get(row, col)) {
        col++
        continue
      }
      const runStart = col
      while (col < count && qr.get(row, col)) col++
      rects.push({
        x: qrX + runStart * module,
        y: qrY + row * module,
        width: (col - runStart) * module,
        height: module,
      })
    }
  }
  return rects
}

/** Lines to draw into an area of the label, from its top or centred */
export type TextBlock = {
  lines: TextLine[]
  area: Rect
  align: "top" | "middle"
}

/** The label's texts, fitted into the text areas of its layout */
export function labelTextBlocks(
  label: SheetLabel,
  layout: LabelLayout,
  labelHeight: number,
  measure: MeasureText,
): TextBlock[] {
  if (layout.kind === "stacked") {
    // The name gets the full width and grows on large labels
    const maxSizes = maxFontSizesFor(labelHeight)
    const name: TextBlock = {
      lines: fitLabelText(label.name, null, layout.name, measure, {
        maxFontSize: maxSizes.name,
      }),
      area: layout.name,
      align: "top",
    }
    if (!(label.path && layout.path)) return [name]
    return [
      name,
      {
        lines: fitPathText(label.path, layout.path, measure, {
          maxFontSize: maxSizes.path,
        }),
        area: layout.path,
        align: "middle",
      },
    ]
  }
  if (layout.kind === "side") {
    const lines = label.path
      ? fitLabelTextWithPath(label.name, label.path, layout.text, measure)
      : fitLabelText(label.name, null, layout.text, measure)
    return [{ lines, area: layout.text, align: "middle" }]
  }
  return []
}

/**
 * Where each line of a block goes (top left of the line, baseline "top"):
 * one below the other, from the area's top or vertically centred in it
 */
export function placeTextLines(
  { lines, area, align }: TextBlock,
  origin: Point,
): { line: TextLine; x: number; y: number }[] {
  const blockHeight = lines.reduce(
    (sum, line) => sum + textLineHeight(line.fontSize),
    0,
  )
  let lineY =
    origin.y +
    area.y +
    (align === "middle" ? Math.max(0, (area.height - blockHeight) / 2) : 0)
  return lines.map((line) => {
    const placed = { line, x: origin.x + area.x, y: lineY }
    lineY += textLineHeight(line.fontSize)
    return placed
  })
}

type PdfDoc = InstanceType<typeof import("jspdf")["jsPDF"]>

/**
 * Writes the label's number into its outline. Label 1 gets a large number,
 * an arrow and "OBEN", so the printed test page shows the top edge.
 */
function drawLabelNumber(
  doc: PdfDoc,
  rect: Rect,
  offset: Offset,
  index: number,
) {
  const x = rect.x + offset.x
  const y = rect.y + offset.y
  const centerX = x + rect.width / 2

  if (index > 0) {
    doc.setTextColor(150)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(10)
    doc.text(String(index + 1), centerX, y + rect.height / 2, {
      align: "center",
      baseline: "middle",
    })
    return
  }

  // Label 1: arrow pointing to the top edge, "OBEN" and a large "1".
  // The arrow is drawn, as the PDF standard fonts have no arrow character
  const unit = Math.min(rect.width, rect.height) / 10
  doc.setFillColor(0, 0, 0)
  doc.triangle(
    centerX,
    y + unit,
    centerX - unit,
    y + 2.2 * unit,
    centerX + unit,
    y + 2.2 * unit,
    "F",
  )
  doc.rect(centerX - unit / 3, y + 2.2 * unit, (2 * unit) / 3, unit, "F")
  doc.setTextColor(0, 0, 0)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(12)
  doc.text("OBEN", centerX, y + 3.6 * unit, {
    align: "center",
    baseline: "top",
  })
  doc.setFontSize(28)
  doc.text("1", centerX, y + rect.height - unit, {
    align: "center",
    baseline: "bottom",
  })
}
