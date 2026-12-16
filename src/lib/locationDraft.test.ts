import { describe, expect, it } from "vitest"
import { hasChanges, type LocationDraft } from "./locationDraft"

const aDraft = (overrides: Partial<LocationDraft> = {}): LocationDraft => ({
  name: "Box 7",
  description: "",
  parentPath: [{ id: 1 }, { id: 2 }],
  marker: { id: 1, x: 0.5, y: 0.5 },
  image: null,
  ...overrides,
})

describe("hasChanges", () => {
  it("is false for the same values, even as new objects", () => {
    expect(
      hasChanges(
        aDraft(),
        aDraft({
          parentPath: [{ id: 1 }, { id: 2 }],
          marker: { id: 1, x: 0.5, y: 0.5 },
        }),
      ),
    ).toBe(false)
  })

  it.each<[string, Partial<LocationDraft>]>([
    ["the name", { name: "Box 8" }],
    ["the description", { description: "Kabel" }],
    ["a new photo", { image: "data:image/webp;base64,AA" }],
    ["another parent", { parentPath: [{ id: 1 }, { id: 3 }] }],
    ["the top level", { parentPath: [] }],
    ["a moved marker", { marker: { id: 1, x: 0.2, y: 0.5 } }],
    ["a removed marker", { marker: null }],
  ])("notices %s", (_, change) => {
    expect(hasChanges(aDraft(), aDraft(change))).toBe(true)
  })
})
