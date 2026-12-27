import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import {
  MAX_RECENT_SEARCHES,
  parseRecentSearches,
  withoutRecentSearch,
  withRecentSearch,
} from "./recentSearches"

describe("parseRecentSearches", () => {
  it("reads a stored list", () => {
    expect(parseRecentSearches('["akku","bohrer"]')).toEqual(["akku", "bohrer"])
  })

  it.each([null, "", "nicht json", '{"a":1}', "[1,2]"])(
    "gives none for %j",
    (stored) => {
      expect(parseRecentSearches(stored)).toEqual([])
    },
  )
})

describe("withRecentSearch", () => {
  it("puts the newest search first, once, ignoring case", () => {
    expect(withRecentSearch(["akku", "Bohrer"], " bohrer ")).toEqual([
      "bohrer",
      "akku",
    ])
  })

  it("ignores an empty search", () => {
    expect(withRecentSearch(["akku"], "  ")).toEqual(["akku"])
  })

  it("keeps at most five, newest first, without duplicates", async () => {
    await fc.assert(
      fc.property(fc.array(fc.string({ minLength: 1 })), (searches) => {
        const list = searches.reduce(withRecentSearch, [] as string[])
        expect(list.length).toBeLessThanOrEqual(MAX_RECENT_SEARCHES)
        const keys = list.map((entry) => entry.toLowerCase())
        expect(new Set(keys).size).toBe(keys.length)
        const last = searches.filter((entry) => entry.trim() !== "").at(-1)
        if (last) expect(list[0]).toBe(last.trim())
      }),
    )
  })
})

describe("withoutRecentSearch", () => {
  it("removes one search", () => {
    expect(withoutRecentSearch(["akku", "bohrer"], "akku")).toEqual(["bohrer"])
  })
})
