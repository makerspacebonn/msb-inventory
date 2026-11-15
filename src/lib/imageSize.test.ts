import { describe, expect, it } from "vitest"
import { fitWithin, MAX_IMAGE_SIDE } from "./imageSize"

describe("fitWithin", () => {
  it.each([
    // a full iPhone photo, cropped square
    [
      { width: 3024, height: 3024 },
      { width: 1600, height: 1600 },
    ],
    [
      { width: 4032, height: 3024 },
      { width: 1600, height: 1200 },
    ],
    [
      { width: 3024, height: 4032 },
      { width: 1200, height: 1600 },
    ],
    // already small enough: unchanged, never scaled up
    [
      { width: 800, height: 600 },
      { width: 800, height: 600 },
    ],
    [
      { width: 1280, height: 1280 },
      { width: 1280, height: 1280 },
    ],
  ])("fits %o into %o", (size, expected) => {
    expect(fitWithin(size)).toEqual(expected)
  })

  it("keeps the longest side within the limit and the aspect ratio", () => {
    for (let width = 1; width <= 6000; width += 337) {
      for (let height = 1; height <= 6000; height += 419) {
        const fitted = fitWithin({ width, height })
        expect(Math.max(fitted.width, fitted.height)).toBeLessThanOrEqual(
          MAX_IMAGE_SIDE,
        )
        expect(fitted.width).toBeGreaterThanOrEqual(1)
        expect(fitted.height).toBeGreaterThanOrEqual(1)
        if (Math.min(fitted.width, fitted.height) > 50) {
          expect(fitted.width / fitted.height).toBeCloseTo(width / height, 1)
        }
      }
    }
  })
})
