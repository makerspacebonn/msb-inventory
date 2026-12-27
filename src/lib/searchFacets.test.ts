import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { matchingFacets, searchFacets, suggestedTags } from "./searchFacets"

const anItem = (overrides: Partial<Parameters<typeof searchFacets>[0][0]>) => ({
  tags: null,
  category: null,
  locationId: 1,
  imagePath: "a.jpg",
  missingSince: null,
  usedUpSince: null,
  consumable: false,
  ...overrides,
})

const noSearch = { text: "", tags: [], categories: [] }

describe("searchFacets", () => {
  const results = [
    anItem({ tags: ["Akku", "18V"], category: "Werkzeug" }),
    anItem({
      tags: ["akku", "Akku", "12V"],
      category: "Werkzeug",
      imagePath: null,
    }),
    anItem({ tags: ["Akku", "18V"], category: "Elektronik", locationId: null }),
    anItem({ tags: ["Akku"], missingSince: new Date(), consumable: true }),
  ]

  it("counts tags once per item, any case, most first", () => {
    expect(searchFacets(results, noSearch).tags).toEqual([
      { value: "18V", count: 2 },
      { value: "12V", count: 1 },
    ])
  })

  it("leaves out what every result has, filters and searched words", () => {
    const facets = searchFacets(
      results,
      { text: "18v", tags: ["12V"], categories: [] },
      ["Akku"],
    )
    expect(facets.tags).toEqual([])
  })

  it("counts categories and on/off filters", () => {
    const facets = searchFacets(results, noSearch)
    expect(facets.categories).toEqual([
      { value: "Werkzeug", count: 2 },
      { value: "Elektronik", count: 1 },
    ])
    expect(facets.flags).toEqual({
      withoutLocation: 1,
      missing: 1,
      usedUp: 0,
      withoutPhoto: 1,
      consumable: 1,
    })
  })

  it("never offers a tag that keeps all results or none", async () => {
    const tags = fc.array(fc.constantFrom("a", "B", "b", "c"), { maxLength: 3 })
    await fc.assert(
      fc.property(fc.array(tags, { minLength: 1, maxLength: 8 }), (lists) => {
        const items = lists.map((list) => anItem({ tags: list }))
        for (const { count } of searchFacets(items, noSearch).tags) {
          expect(count).toBeGreaterThan(0)
          expect(count).toBeLessThan(items.length)
        }
      }),
    )
  })
})

describe("suggestedTags", () => {
  const facets = {
    tags: [
      { value: "A", count: 5 },
      { value: "B", count: 2 },
      { value: "C", count: 1 },
    ],
    categories: [],
    flags: {
      withoutLocation: 0,
      missing: 0,
      usedUp: 0,
      withoutPhoto: 0,
      consumable: 0,
    },
  }

  it("offers tags that keep at least two results", () => {
    expect(suggestedTags(facets, 7).map(({ value }) => value)).toEqual([
      "A",
      "B",
    ])
  })

  it("offers none for six results or fewer", () => {
    expect(suggestedTags(facets, 6)).toEqual([])
  })
})

describe("matchingFacets", () => {
  it("finds facets by part of their value, any case", () => {
    const facets = [
      { value: "Akku", count: 3 },
      { value: "Bohrer", count: 2 },
    ]
    expect(matchingFacets(facets, "KK")).toEqual([{ value: "Akku", count: 3 }])
    expect(matchingFacets(facets, " ")).toEqual(facets)
  })
})
