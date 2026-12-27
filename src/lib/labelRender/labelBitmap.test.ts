import { readFileSync } from "node:fs"
import { join } from "node:path"
import jsQR from "jsqr"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { type LabelBitmap, renderLabel, wrapText } from "./labelBitmap"
import { labelPixels } from "./labelPixels"
import { makeQr } from "./labelQr"

// Roll sizes the printers report (2026-12-03): P21 14 × 40 mm, and the
// untagged 14 × 30 mm roll, for which the firmware pads 24 rows in front, so
// it reports 216; PM270 54 × 30 mm die-cut labels and its low 11 mm strip
const P21 = { widthPx: 96, heightPx: 320 }
const P21_SHORT = { widthPx: 96, heightPx: 216 }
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
  const byte = defined(bmp.data[y * (bmp.widthPx / 8) + (x >> 3)], "byte")
  return ((byte >> (7 - (x & 7))) & 1) === 0
}

function blackInRows(bmp: LabelBitmap, from: number, to: number): number {
  let count = 0
  for (let y = from; y < to; y++)
    for (let x = 0; x < bmp.widthPx; x++) if (isBlack(bmp, x, y)) count++
  return count
}

// Recorded from the app's renderer after checking the layout by eye.
// Regenerate a file only after checking a print of it
describe("renderLabel golden files", () => {
  // Rendered by the firmware itself (LabelPrinter-esp docs/reference, commit
  // 0b37685) on its former 96 × 284 roll: the P21 layout and text sizes are
  // the firmware's, which users know from before the app rendered labels
  it("matches the firmware's P21 label pixel for pixel", () => {
    const size = { widthPx: 96, heightPx: 284 }
    expect(Buffer.from(render(size).data)).toEqual(
      fixture("p21-firmware-96x284.b64"),
    )
  })

  it.each([
    ["P21", P21, "p21-96x320.b64"],
    ["P21 short", P21_SHORT, "p21-96x216.b64"],
    ["PM270", PM270, "pm270-384x240.b64"],
    ["PM270 strip", PM270_STRIP, "pm270-384x88.b64"],
  ])("renders the %s label as recorded", (_, size, file) => {
    expect(Buffer.from(render(size).data)).toEqual(fixture(file))
  })
})

describe("renderLabel", () => {
  it.each([
    ["P21", P21, 3840],
    ["P21 short", P21_SHORT, 2592],
    ["PM270", PM270, 11520],
    ["PM270 strip", PM270_STRIP, 4224],
  ])("renders a %s label as 1 bit per pixel", (_, size, bytes) => {
    const bmp = render(size)
    expect(bmp).toMatchObject(size)
    expect(bmp.data).toHaveLength(bytes)
  })

  // The short P21 roll lets the logo come within 2 rows of the end: the
  // firmware leaves about 2 mm of the label blank below the bitmap
  it.each([
    ["P21", P21, 10],
    ["P21 short", P21_SHORT, 2],
    ["PM270", PM270, 10],
    ["PM270 strip", PM270_STRIP, 10],
  ])(
    "keeps the first 10 rows of a %s label blank, and the last %i",
    (_, size, bottom) => {
      const bmp = render(size, { name: "Ein sehr langer Name ".repeat(10) })
      expect(blackInRows(bmp, 0, 10)).toBe(0)
      expect(blackInRows(bmp, size.heightPx - bottom, size.heightPx)).toBe(0)
    },
  )

  it("fits QR code, ID, 4 name lines and the logo on the short P21 roll", () => {
    const name = "Akkuschrauber Bosch GSR 18V mit zwei Akkus und Ladegerät"
    const bmp = render(P21_SHORT, { name })
    // Compact spacing: name lines start at row 123, 9 rows apart; the
    // fourth line ends at row 157, the logo fills rows 163 to 212
    expect(blackInRows(bmp, 150, 157)).toBeGreaterThan(0)
    expect(blackInRows(bmp, 163, 213)).toBeGreaterThan(0)
    expect(blackInRows(bmp, 213, 216)).toBe(0)
  })

  // Large labels have less white around a bigger QR code (PRINT-009)
  it.each([
    ["an item", reference],
    [
      "a place",
      { id: "Ort 12345", link: "https://zeug.makerspacebonn.de/l/12345" },
    ],
  ])(
    "draws a QR code that can be scanned on a PM270 label of %s",
    (_, content) => {
      const { data, widthPx, heightPx } = render(PM270, content)
      const scanned = jsQR(
        labelPixels(data, widthPx, heightPx),
        widthPx,
        heightPx,
      )
      expect(scanned?.data).toBe(content.link)
    },
  )

  it("draws each QR module as 5 × 5 dots on the PM270, with white around", () => {
    const bmp = render(PM270)
    const qr = defined(makeQr(reference.link) ?? undefined, "QR code")
    const wrong: string[] = []
    // 4 modules of white on the right and below; left and top are margins
    for (let y = 0; y < (qr.size + 4) * 5; y++)
      for (let x = 0; x < (qr.size + 4) * 5; x++) {
        const [col, row] = [Math.floor(x / 5), Math.floor(y / 5)]
        const dark = col < qr.size && row < qr.size && qr.isDark(col, row)
        if (isBlack(bmp, 8 + x, 16 + y) !== dark) wrong.push(`${x},${y}`)
      }
    expect(wrong).toEqual([])
  })

  it("puts the logo across a large label, clear of a name of any length", () => {
    const logoTop = 194
    const long = render(PM270, { name: "Sehr langer Name mit gj ".repeat(10) })
    const short = render(PM270, { name: "Zange" })
    expect(blackInRows(long, logoTop - 8, logoTop)).toBe(0)
    expect(long.data.slice(logoTop * 48)).toEqual(
      short.data.slice(logoTop * 48),
    )
    expect(blackInRows(short, logoTop, 230)).toBeGreaterThan(1000)
  })

  it.each([
    [320, 240],
    [240, 200],
    [176, 176],
  ])("fills other large labels, %i × %i", (widthPx, heightPx) => {
    const bmp = render({ widthPx, heightPx })
    expect(blackInRows(bmp, 0, 10)).toBe(0)
    expect(blackInRows(bmp, heightPx - 10, heightPx)).toBe(0)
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
