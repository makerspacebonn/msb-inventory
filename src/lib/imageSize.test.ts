import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import {
  ENCODE_STEPS,
  type EncodeStep,
  encodeWithinBudget,
  fitWithin,
  MAX_IMAGE_DATA_URL_LENGTH,
  MAX_IMAGE_SIDE,
} from "./imageSize"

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

describe("encodeWithinBudget", () => {
  // Fakes the JPEG encoder: the size grows with pixels and quality, as it
  // does for a photo full of detail
  const encodeBusy = ({ maxSide, quality }: EncodeStep) =>
    "x".repeat(Math.round(maxSide * maxSide * quality * 0.6))

  it("keeps the first step when the image is small enough", () => {
    const tried: EncodeStep[] = []
    const result = encodeWithinBudget((step) => {
      tried.push(step)
      return "small"
    })
    expect(result).toBe("small")
    expect(tried).toEqual([ENCODE_STEPS[0]])
  })

  it("steps down until a detailed photo fits the budget", () => {
    const result = encodeWithinBudget(encodeBusy)
    expect(result.length).toBeLessThanOrEqual(MAX_IMAGE_DATA_URL_LENGTH)
    // A 1600 px detailed photo doesn't fit at the first step
    const first = defined(ENCODE_STEPS[0], "first step")
    expect(encodeBusy(first).length).toBeGreaterThan(MAX_IMAGE_DATA_URL_LENGTH)
  })

  it("returns the smallest step when nothing fits", () => {
    const last = ENCODE_STEPS.at(-1)
    const result = encodeWithinBudget(() => "x".repeat(10 ** 7))
    expect(result).toHaveLength(10 ** 7)
    expect(last?.maxSide).toBeLessThan(
      defined(ENCODE_STEPS[0], "first step").maxSide,
    )
  })

  it("only ever gets smaller from step to step", () => {
    let a: (typeof ENCODE_STEPS)[number] | undefined
    for (const b of ENCODE_STEPS) {
      if (a) {
        expect(b.maxSide).toBeLessThanOrEqual(a.maxSide)
        expect(b.maxSide * b.maxSide * b.quality).toBeLessThan(
          a.maxSide * a.maxSide * a.quality,
        )
      }
      a = b
    }
  })

  it("keeps a single image plus form fields under the 1 MB proxy limit", () => {
    expect(MAX_IMAGE_DATA_URL_LENGTH).toBeLessThanOrEqual(800_000)
  })
})
