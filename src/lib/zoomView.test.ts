import { describe, expect, it } from "vitest"
import {
  clampView,
  FITTED,
  fitInto,
  MAX_SCALE,
  onScreen,
  panBy,
  zoomAt,
  zoomTo,
} from "./zoomView"

const STAGE = { width: 400, height: 600 }
const LANDSCAPE = fitInto(4 / 3, STAGE) // 400 × 300

describe("fitInto", () => {
  it.each([
    [4 / 3, { width: 400, height: 300 }],
    [1 / 2, { width: 300, height: 600 }],
    [2 / 3, { width: 400, height: 600 }],
  ])("fits a photo of aspect %s", (aspect, size) => {
    expect(fitInto(aspect, STAGE)).toEqual(size)
  })
})

describe("clampView", () => {
  it("keeps the scale between 1 and the maximum", () => {
    expect(clampView({ scale: 0.3, x: 0, y: 0 }, LANDSCAPE, STAGE).scale).toBe(
      1,
    )
    expect(clampView({ scale: 99, x: 0, y: 0 }, LANDSCAPE, STAGE).scale).toBe(
      MAX_SCALE,
    )
  })

  it("doesn't move a photo that fits", () => {
    expect(clampView({ scale: 1, x: 50, y: -40 }, LANDSCAPE, STAGE)).toEqual(
      FITTED,
    )
  })

  it("lets a zoomed photo move only until its edge", () => {
    // 2× is 800 × 600: 200 px sideways, nothing up or down
    expect(clampView({ scale: 2, x: 500, y: 90 }, LANDSCAPE, STAGE)).toEqual({
      scale: 2,
      x: 200,
      y: 0,
    })
  })
})

describe("zoomAt", () => {
  it("keeps the point under the fingers in place", () => {
    const at = { x: 100, y: 50 }
    const view = zoomAt(FITTED, 2, at, LANDSCAPE, STAGE)
    // The photo point that was at `at` (100, 50 from the middle at 1×)
    expect(onScreen({ x: 75, y: 66.67 }, view, LANDSCAPE).x).toBeCloseTo(at.x)
  })

  it("zooms back out to the fitted photo", () => {
    const zoomed = zoomAt(FITTED, 3, { x: 150, y: 100 }, LANDSCAPE, STAGE)
    expect(zoomAt(zoomed, 1, { x: -80, y: 0 }, LANDSCAPE, STAGE)).toEqual(
      FITTED,
    )
  })
})

describe("zoomTo", () => {
  it("puts the marker in the middle", () => {
    const marker = { x: 60, y: 45 }
    const view = zoomTo(marker, 2.5, LANDSCAPE, STAGE)
    const at = onScreen(marker, view, LANDSCAPE)
    expect(at.x).toBeCloseTo(0)
    expect(at.y).toBeCloseTo(0)
  })

  it("stops at the edge for a marker near it", () => {
    const marker = { x: 98, y: 50 }
    const view = zoomTo(marker, 2, LANDSCAPE, STAGE)
    expect(view.x).toBe(-200)
    expect(onScreen(marker, view, LANDSCAPE).x).toBeLessThan(STAGE.width / 2)
  })

  // The marker never leaves the stage, however far it is zoomed
  it.each([1, 1.5, 2.5, 4, 5])("keeps every marker visible at %s×", (scale) => {
    for (const x of [0, 10, 50, 90, 100]) {
      for (const y of [0, 10, 50, 90, 100]) {
        const at = onScreen(
          { x, y },
          zoomTo({ x, y }, scale, LANDSCAPE, STAGE),
          LANDSCAPE,
        )
        expect(Math.abs(at.x)).toBeLessThanOrEqual(STAGE.width / 2 + 1e-9)
        expect(Math.abs(at.y)).toBeLessThanOrEqual(STAGE.height / 2 + 1e-9)
      }
    }
  })
})

describe("panBy", () => {
  it("moves a zoomed photo with the finger, up to its edge", () => {
    const zoomed = { scale: 2, x: 0, y: 0 }
    expect(panBy(zoomed, { x: 30, y: 30 }, LANDSCAPE, STAGE)).toEqual({
      scale: 2,
      x: 30,
      y: 0,
    })
    expect(panBy(zoomed, { x: -900, y: 0 }, LANDSCAPE, STAGE).x).toBe(-200)
  })
})
