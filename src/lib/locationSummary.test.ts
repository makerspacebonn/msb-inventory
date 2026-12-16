import { describe, expect, it } from "vitest"
import { locationSummary, whyNotDeletable } from "./locationSummary"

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

describe("whyNotDeletable", () => {
  it.each([
    [3, 5, "Geht erst, wenn er leer ist: 3 Unterorte, 5 Items"],
    [1, 0, "Geht erst, wenn er leer ist: 1 Unterort"],
    [0, 1, "Geht erst, wenn er leer ist: 1 Item"],
    [0, 0, null],
  ])("%d sublocations and %d items: %j", (sub, items, reason) => {
    expect(whyNotDeletable(sub, items)).toBe(reason)
  })
})
