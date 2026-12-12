import { describe, expect, it } from "vitest"
import {
  KEEP_NEW_IMAGES_MS,
  planImageCleanup,
  type StoredImage,
} from "./imageCleanup"

const NOW = new Date("2026-12-12T12:00:00Z")
const DAY = 24 * 60 * 60 * 1000

const anImage = (overrides: Partial<StoredImage> = {}): StoredImage => ({
  folder: "items",
  name: "a.jpg",
  bytes: 100,
  modifiedAt: new Date(NOW.getTime() - 30 * DAY),
  ...overrides,
})

describe("planImageCleanup", () => {
  it("removes old images nothing names, and adds up their size", () => {
    const plan = planImageCleanup(
      [
        anImage({ name: "unused.jpg", bytes: 300 }),
        anImage({ name: "shown.jpg" }),
        anImage({ folder: "locations", name: "unused2.png", bytes: 200 }),
      ],
      new Set(["shown.jpg"]),
      NOW,
    )
    expect(plan).toEqual({
      kind: "remove",
      images: [
        expect.objectContaining({ name: "unused.jpg" }),
        expect.objectContaining({ name: "unused2.png" }),
      ],
      bytes: 500,
    })
  })

  it.each([
    ["just written", 0],
    ["almost a day old", KEEP_NEW_IMAGES_MS - 1],
  ])("keeps an image %s: its row may still be on the way", (_case, age) => {
    const image = anImage({ modifiedAt: new Date(NOW.getTime() - age) })
    expect(planImageCleanup([image], new Set(["other.jpg"]), NOW)).toEqual({
      kind: "remove",
      images: [],
      bytes: 0,
    })
  })

  it("removes an image from exactly a day ago", () => {
    const image = anImage({
      modifiedAt: new Date(NOW.getTime() - KEEP_NEW_IMAGES_MS),
    })
    const plan = planImageCleanup([image], new Set(["other.jpg"]), NOW)
    expect(plan.kind === "remove" && plan.images).toHaveLength(1)
  })

  it("keeps a name used in another folder", () => {
    const image = anImage({ folder: "locations", name: "shared.jpg" })
    const plan = planImageCleanup([image], new Set(["shared.jpg"]), NOW)
    expect(plan.kind === "remove" && plan.images).toEqual([])
  })

  it("refuses when images exist but the database names none", () => {
    expect(planImageCleanup([anImage()], new Set(), NOW)).toEqual({
      kind: "refused",
      reason: "no-references",
    })
  })

  it("has nothing to do without images", () => {
    expect(planImageCleanup([], new Set(), NOW)).toEqual({
      kind: "remove",
      images: [],
      bytes: 0,
    })
  })
})
