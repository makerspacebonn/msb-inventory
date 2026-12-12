import { describe, expect, it } from "vitest"
import { cropAround } from "./cropAround"

const FRAME = 4 / 3

describe("cropAround", () => {
  it("leaves a photo of the frame's shape as it is", () => {
    expect(cropAround(FRAME, FRAME, { x: 20, y: 70 })).toEqual({
      photo: { left: 0, top: 0, width: 100, height: 100 },
      marker: { x: 20, y: 70 },
    })
  })

  it("moves an upright photo so the marker is in the middle", () => {
    // 3:4 in a 4:3 frame is 16/9 times as high as the frame
    const { photo, marker } = cropAround(3 / 4, FRAME, { x: 50, y: 50 })
    expect(photo.width).toBe(100)
    expect(photo.height).toBeCloseTo((100 * 16) / 9)
    expect(marker.y).toBeCloseTo(50)
  })

  it("stops at the photo's edge for a marker near it", () => {
    const { photo, marker } = cropAround(3 / 4, FRAME, { x: 50, y: 5 })
    expect(photo.top).toBe(0)
    expect(marker.y).toBeCloseTo((5 * 16) / 9)
  })

  it("crops a wide photo at the sides", () => {
    const { photo, marker } = cropAround(2, FRAME, { x: 90, y: 40 })
    expect(photo.height).toBe(100)
    expect(photo.left + photo.width).toBeCloseTo(100)
    expect(marker.y).toBe(40)
  })

  it("centres a photo without marker", () => {
    const { photo } = cropAround(2, FRAME)
    expect(photo.left).toBeCloseTo(-25)
  })

  // Invariants over many shapes and markers
  const aspects = [0.3, 0.5, 0.75, 1, 4 / 3, 1.5, 2, 3]
  const places = [0, 1, 10, 33, 50, 67, 90, 99, 100]
  it.each(aspects)(
    "covers the frame and keeps the marker visible (%s)",
    (aspect) => {
      for (const x of places) {
        for (const y of places) {
          const { photo, marker } = cropAround(aspect, FRAME, { x, y })
          expect(photo.left).toBeLessThanOrEqual(0)
          expect(photo.top).toBeLessThanOrEqual(0)
          expect(photo.left + photo.width).toBeGreaterThanOrEqual(100 - 1e-9)
          expect(photo.top + photo.height).toBeGreaterThanOrEqual(100 - 1e-9)
          // The photo keeps its shape
          expect((photo.width / photo.height) * FRAME).toBeCloseTo(aspect)
          for (const at of [marker.x, marker.y]) {
            expect(at).toBeGreaterThanOrEqual(-1e-9)
            expect(at).toBeLessThanOrEqual(100 + 1e-9)
          }
        }
      }
    },
  )
})
