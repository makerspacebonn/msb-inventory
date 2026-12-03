import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { type LabelBitmap, renderLabel, wrapText } from "./labelBitmap"

// Roll sizes the printers report (2026-12-03): P21 14 × 30 mm, PM270 54 × 30 mm
// die-cut labels, and the PM270's low 11 mm strip
const P21 = { widthPx: 96, heightPx: 240 }
const PM270 = { widthPx: 384, heightPx: 240 }
const PM270_STRIP = { widthPx: 384, heightPx: 88 }

const reference = {
  link: "https://zeug.makerspacebonn.de/i/1259",
  id: "1259",
  name: "Test Item",
}

function fixture(file: string): Buffer {
  const b64 = readFileSync(join(__dirname, "fixtures", file), "utf8")
  return Buffer.from(b64.trim(), "base64")
}

function render(
  size: { widthPx: number; heightPx: number },
  overrides: Partial<typeof reference> = {},
): LabelBitmap {
  const result = renderLabel({ ...reference, ...overrides }, size)
  if (!result.ok) throw new Error(`render failed: ${result.reason}`)
  return result.bitmap
}

function isBlack(bmp: LabelBitmap, x: number, y: number): boolean {
  const byte = bmp.data[y * (bmp.widthPx / 8) + (x >> 3)]
  return ((byte >> (7 - (x & 7))) & 1) === 0
}

function blackInRows(bmp: LabelBitmap, from: number, to: number): number {
  let count = 0
  for (let y = from; y < to; y++)
    for (let x = 0; x < bmp.widthPx; x++) if (isBlack(bmp, x, y)) count++
  return count
}

// Recorded from the app's renderer after checking the layout by eye.
// The P21 layout is the firmware's: at its former 96 × 284 roll the app
// matched LabelPrinter-esp's reference bitmap pixel for pixel (2026-12-03).
// Regenerate a file only after checking a print of it
describe("renderLabel golden files", () => {
  it.each([
    ["P21", P21, "p21-96x240.b64"],
    ["PM270", PM270, "pm270-384x240.b64"],
    ["PM270 strip", PM270_STRIP, "pm270-384x88.b64"],
  ])("renders the %s label as recorded", (_, size, file) => {
    expect(Buffer.from(render(size).data)).toEqual(fixture(file))
  })
})

describe("renderLabel", () => {
  it.each([
    ["P21", P21, 2880],
    ["PM270", PM270, 11520],
    ["PM270 strip", PM270_STRIP, 4224],
  ])("renders a %s label as 1 bit per pixel", (_, size, bytes) => {
    const bmp = render(size)
    expect(bmp).toMatchObject(size)
    expect(bmp.data).toHaveLength(bytes)
  })

  it.each([
    ["P21", P21],
    ["PM270", PM270],
    ["PM270 strip", PM270_STRIP],
  ])("keeps the first and last 10 rows of a %s label blank", (_, size) => {
    const bmp = render(size, { name: "Ein sehr langer Name ".repeat(10) })
    expect(blackInRows(bmp, 0, 10)).toBe(0)
    expect(blackInRows(bmp, size.heightPx - 10, size.heightPx)).toBe(0)
  })

  it("draws the same pixels every time", () => {
    expect(render(PM270).data).toEqual(render(PM270).data)
  })

  it("draws the QR code's top-left finder pattern on the P21", () => {
    // Version 3 at 3 px per module, centred: starts at x 4, y 10
    expect(isBlack(render(P21), 4, 10)).toBe(true)
    expect(isBlack(render(P21), 3, 10)).toBe(false)
  })

  it.each([
    ["width not a multiple of 8", { widthPx: 100, heightPx: 284 }],
    ["too narrow for the QR code", { widthPx: 24, heightPx: 284 }],
    ["too short for QR code and text", { widthPx: 96, heightPx: 90 }],
    ["too low for a wide label", { widthPx: 384, heightPx: 40 }],
    ["no rows", { widthPx: 96, heightPx: 0 }],
  ])("refuses a label %s", (_, size) => {
    expect(renderLabel(reference, size)).toEqual({
      ok: false,
      reason: "unsupported_size",
    })
  })

  it("refuses a link that doesn't fit a QR code", () => {
    expect(
      renderLabel(
        { ...reference, link: `https://x.de/${"a".repeat(400)}` },
        P21,
      ),
    ).toEqual({ ok: false, reason: "link_too_long" })
  })

  it("prints characters the font lacks as a placeholder, not blank", () => {
    const withEmoji = render(P21, { name: "🔧" })
    const withAscii = render(P21, { name: "x" })
    expect(withEmoji.data).not.toEqual(withAscii.data)
  })
})

describe("wrapText", () => {
  const lines = (text: string, perLine: number, max: number) =>
    wrapText(text, perLine, max).map((l) => l.join(""))

  it.each([
    ["Test Item", 16, 10, ["Test Item"]],
    ["Akkuschrauber Bosch GSR", 16, 10, ["Akkuschrauber", "Bosch GSR"]],
    ["Gewindeschneidesatz", 16, 10, ["Gewindeschneides", "atz"]],
    ["Größe Ölfass", 16, 10, ["Größe Ölfass"]],
    ["eins zwei drei vier", 9, 10, ["eins zwei", "drei vier"]],
    ["eins zwei drei vier fünf", 9, 2, ["eins zwei", "drei vi.."]],
    ["abcdefghijklmnop", 8, 1, ["abcdef.."]],
    ["", 16, 10, []],
  ])("wraps %j at %i chars, %i lines", (text, perLine, max, expected) => {
    expect(lines(text, perLine, max)).toEqual(expected)
  })
})
