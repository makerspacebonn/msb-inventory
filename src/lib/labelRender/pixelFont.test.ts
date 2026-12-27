import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { NAME_GLYPHS } from "./labelAssets.gen"
import { measure, parseFont, wrapToWidth } from "./pixelFont"

const font = parseFont(NAME_GLYPHS)

describe("the font of large labels", () => {
  it.each([..."AZaz09 ÄÖÜäöüß€µΩØ°²±×–„“…éčł"])("has %j", (char) => {
    expect(font.has(char)).toBe(true)
  })

  it("prints characters it lacks as a question mark", () => {
    expect(measure(font, "🔧")).toBe(measure(font, "?"))
  })

  it("draws an umlaut typed as two characters as one", () => {
    expect(measure(font, "a\u0308")).toBe(measure(font, "ä"))
  })
})

describe("wrapToWidth", () => {
  it("breaks between words", () => {
    expect(wrapToWidth(font, "Akkuschrauber Bosch GSR 18V", 209, 4)).toEqual([
      "Akkuschrauber",
      "Bosch GSR 18V",
    ])
  })

  it("breaks a word only when it is wider than a line", () => {
    const lines = wrapToWidth(font, "Der Gewindeschneidesatz", 150, 4)
    expect(lines[0]).toBe("Der")
    expect(lines.slice(1).join("")).toBe("Gewindeschneidesatz")
    expect(lines).toHaveLength(3)
  })

  it("ends a text that is too long with …", () => {
    const lines = wrapToWidth(font, "eins zwei drei vier fünf sechs", 100, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/…$/)
  })

  it("gives nothing for an empty text", () => {
    expect(wrapToWidth(font, "  ", 200, 4)).toEqual([])
  })

  it("never makes a line too wide or too many lines, and loses no text", async () => {
    await fc.assert(
      fc.property(
        fc.string(),
        fc.integer({ min: 60, max: 400 }),
        fc.integer({ min: 1, max: 5 }),
        (text, width, maxLines) => {
          const lines = wrapToWidth(font, text, width, maxLines)
          expect(lines.length).toBeLessThanOrEqual(maxLines)
          for (const line of lines)
            expect(measure(font, line)).toBeLessThanOrEqual(width)
          const all = wrapToWidth(font, text, width, Number.POSITIVE_INFINITY)
          expect(all.join("").replace(/\s/g, "")).toBe(
            text.normalize("NFC").replace(/\s/g, ""),
          )
        },
      ),
    )
  })
})
