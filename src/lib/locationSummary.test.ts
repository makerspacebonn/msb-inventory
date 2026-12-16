import { describe, expect, it } from "vitest"
import { locationSummary } from "./locationSummary"

describe("locationSummary", () => {
  it.each([
    [10, 7, "10 Unterorte · 7 Items"],
    [1, 1, "1 Unterort · 1 Item"],
    [3, 0, "3 Unterorte"],
    [0, 2, "2 Items"],
    [0, 0, "Noch leer"],
  ])("%d sublocations and %d items read %j", (sub, items, text) => {
    expect(locationSummary(sub, items)).toBe(text)
  })
})
