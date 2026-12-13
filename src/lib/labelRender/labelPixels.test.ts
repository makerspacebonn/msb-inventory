import { describe, expect, it } from "vitest"
import { labelPixels } from "./labelPixels"

const colorAt = (
  pixels: Uint8ClampedArray,
  widthPx: number,
  x: number,
  y: number,
) => Array.from(pixels.slice((y * widthPx + x) * 4, (y * widthPx + x) * 4 + 4))

describe("labelPixels", () => {
  it("turns set bits white and the others black, all opaque", () => {
    // 16 × 2 px: row 0 is 10000000 00000001, row 1 is all set
    const bitmap = new Uint8Array([0b1000_0000, 0b0000_0001, 0xff, 0xff])
    const pixels = labelPixels(bitmap, 16, 2)

    expect(pixels).toHaveLength(16 * 2 * 4)
    expect(colorAt(pixels, 16, 0, 0)).toEqual([255, 255, 255, 255])
    expect(colorAt(pixels, 16, 1, 0)).toEqual([0, 0, 0, 255])
    expect(colorAt(pixels, 16, 15, 0)).toEqual([255, 255, 255, 255])
    expect(colorAt(pixels, 16, 7, 1)).toEqual([255, 255, 255, 255])
  })
})
