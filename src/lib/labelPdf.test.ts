import { describe, expect, it } from "vitest"
import {
  labelTextBlocks,
  placeTextLines,
  type QrModules,
  qrModuleRects,
  type SheetLabel,
} from "./labelPdf"
import {
  layoutLabel,
  type MeasureText,
  type TextLine,
  textLineHeight,
} from "./labelSheets"

/** A QR code from rows of "#" (dark) and "." (light) */
const qrOf = (...rows: string[]): QrModules => ({
  size: rows.length,
  get: (row, col) => rows[row]?.[col] === "#",
})

const line = (text: string, fontSize = 10): TextLine => ({
  text,
  fontSize,
  bold: false,
})

// 1 mm per character at 12 pt
const measure: MeasureText = (text, fontSize) => (text.length * fontSize) / 12

const aLabel = (overrides: Partial<SheetLabel> = {}): SheetLabel => ({
  url: "https://inventory.test/items/1",
  name: "Drill",
  path: null,
  ...overrides,
})

describe("qrModuleRects", () => {
  it("merges each run of dark modules in a row into one rectangle", () => {
    // 3 modules plus one quiet module on each side: 5 modules of 2 mm
    const rects = qrModuleRects(qrOf("##.", ".#.", "#.#"), {
      x: 10,
      y: 20,
      size: 10,
    })
    expect(rects).toEqual([
      { x: 12, y: 22, width: 4, height: 2 },
      { x: 14, y: 24, width: 2, height: 2 },
      { x: 12, y: 26, width: 2, height: 2 },
      { x: 16, y: 26, width: 2, height: 2 },
    ])
  })

  it("leaves the quiet zone around the code free", () => {
    const box = { x: 5, y: 7, size: 12 }
    const rects = qrModuleRects(qrOf("##", "##"), box)
    expect(rects).toEqual([
      { x: 8, y: 10, width: 6, height: 3 },
      { x: 8, y: 13, width: 6, height: 3 },
    ])
  })

  it("draws nothing for an all light code", () => {
    expect(qrModuleRects(qrOf("..", ".."), { x: 0, y: 0, size: 4 })).toEqual([])
  })
})

describe("placeTextLines", () => {
  const area = { x: 3, y: 4, width: 30, height: 20 }
  const origin = { x: 100, y: 200 }
  const lines = [line("one", 10), line("two", 8)]
  const blockHeight = textLineHeight(10) + textLineHeight(8)

  it("starts at the top of the area and puts each line below the last", () => {
    const placed = placeTextLines({ lines, area, align: "top" }, origin)
    expect(placed).toEqual([
      { line: lines[0], x: 103, y: 204 },
      { line: lines[1], x: 103, y: 204 + textLineHeight(10) },
    ])
  })

  it("centres the block vertically in the area", () => {
    const placed = placeTextLines({ lines, area, align: "middle" }, origin)
    expect(placed[0]?.y).toBeCloseTo(204 + (20 - blockHeight) / 2)
  })

  it("starts at the top when the block is higher than the area", () => {
    const low = { ...area, height: 1 }
    const placed = placeTextLines({ lines, area: low, align: "middle" }, origin)
    expect(placed[0]?.y).toBe(204)
  })
})

describe("labelTextBlocks", () => {
  it("puts the name on top of a stacked label and centres the path", () => {
    const layout = layoutLabel(63.5, 46.6)
    if (layout.kind !== "stacked") throw new Error(`got ${layout.kind}`)
    const blocks = labelTextBlocks(
      aLabel({ path: ["Workshop", "Shelf"] }),
      layout,
      46.6,
      measure,
    )
    expect(blocks.map((b) => [b.area, b.align])).toEqual([
      [layout.name, "top"],
      [layout.path, "middle"],
    ])
    expect(blocks[0]?.lines.map((l) => l.text).join(" ")).toContain("Drill")
  })

  it("has only the name without a path", () => {
    const layout = layoutLabel(63.5, 46.6)
    expect(labelTextBlocks(aLabel(), layout, 46.6, measure)).toHaveLength(1)
  })

  it("centres name and path beside the QR code on a low label", () => {
    const layout = layoutLabel(60, 18)
    if (layout.kind !== "side") throw new Error(`got ${layout.kind}`)
    const blocks = labelTextBlocks(
      aLabel({ path: ["Workshop"] }),
      layout,
      18,
      measure,
    )
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ area: layout.text, align: "middle" })
    const text = blocks[0]?.lines.map((l) => l.text).join(" ")
    expect(text).toContain("Drill")
    expect(text).toContain("Workshop")
  })

  it("has no text on a label too small for it", () => {
    const layout = layoutLabel(12, 12)
    expect(layout.kind).toBe("qr-only")
    expect(labelTextBlocks(aLabel(), layout, 12, measure)).toEqual([])
  })
})
