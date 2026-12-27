import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import {
  buildSearchQuery,
  categorySearchTerm,
  containsLike,
  itemIdIn,
  parseSearchQuery,
  patternToLike,
  propertyFilter,
  propertySearchTerm,
  refineSearch,
  tagSearchTerm,
  wordStartRegex,
} from "./searchQuery"

describe("parseSearchQuery", () => {
  it("keeps a query without category filters as text", () => {
    expect(parseSearchQuery("Bohrmaschine Makita")).toEqual({
      text: "Bohrmaschine Makita",
      categories: [],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("reads a quoted category, including spaces", () => {
    expect(parseSearchQuery('cat:"3D Druck"')).toEqual({
      text: "",
      categories: ["3D Druck"],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("reads an unquoted category up to the next space", () => {
    expect(parseSearchQuery("cat:Elektro* akku")).toEqual({
      text: "akku",
      categories: ["Elektro*"],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("separates category filters from free text anywhere in the query", () => {
    expect(
      parseSearchQuery('akku cat:"Elektrowerkzeug" bosch CAT:Messtechnik'),
    ).toEqual({
      text: "akku bosch",
      categories: ["Elektrowerkzeug", "Messtechnik"],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("ignores empty category filters", () => {
    expect(parseSearchQuery('cat:"" bohrer')).toEqual({
      text: "bohrer",
      categories: [],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("only treats cat: at the start of a word as a filter", () => {
    expect(parseSearchQuery("bobcat:x")).toEqual({
      text: "bobcat:x",
      categories: [],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })
})

describe("parseSearchQuery with tags", () => {
  it("reads tag filters next to categories and text", () => {
    expect(
      parseSearchQuery('tag:"Akku Pack" cat:Elektro* bosch TAG:Schrauben'),
    ).toEqual({
      text: "bosch",
      categories: ["Elektro*"],
      tags: ["Akku Pack", "Schrauben"],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })
})

describe("buildSearchQuery", () => {
  it("round-trips through parseSearchQuery", () => {
    const parsed = {
      text: "akku",
      categories: ["Elektrowerkzeug", "3D*"],
      tags: ["Bohren", "Elektro"],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    }
    const query = buildSearchQuery(parsed)
    expect(query).toBe(
      'cat:"Elektrowerkzeug" cat:"3D*" tag:"Bohren" tag:"Elektro" akku',
    )
    expect(parseSearchQuery(query)).toEqual(parsed)
  })

  it("builds the terms category and tag links search for", () => {
    expect(categorySearchTerm("3D-Druck")).toBe('cat:"3D-Druck"')
    expect(tagSearchTerm("Löten")).toBe('tag:"Löten"')
  })
})

describe("on/off filters", () => {
  it.each([
    { query: "ohne:ort", text: "", withoutLocation: true },
    { query: "kabel OHNE:Ort usb", text: "kabel usb", withoutLocation: true },
    { query: "ohne:orts", text: "ohne:orts", withoutLocation: false },
    { query: "xohne:ort", text: "xohne:ort", withoutLocation: false },
    { query: "ohne ort", text: "ohne ort", withoutLocation: false },
  ])("$query → $withoutLocation", ({ query, text, withoutLocation }) => {
    expect(parseSearchQuery(query)).toEqual({
      text,
      categories: [],
      tags: [],
      properties: [],
      withoutLocation,
      missing: false,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it.each([
    { query: "ist:vermisst", text: "" },
    { query: "bohrer IST:Vermisst", text: "bohrer" },
  ])("reads $query as reported missing", ({ query, text }) => {
    expect(parseSearchQuery(query)).toEqual({
      text,
      categories: [],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: true,
      usedUp: false,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it.each([
    { query: "ist:leer", text: "" },
    { query: "kleber IST:Leer", text: "kleber" },
  ])("reads $query as reported used up", ({ query, text }) => {
    expect(parseSearchQuery(query)).toEqual({
      text,
      categories: [],
      tags: [],
      properties: [],
      withoutLocation: false,
      missing: false,
      usedUp: true,
      withoutPhoto: false,
      consumable: false,
    })
  })

  it("keeps words that only start like the filter as text", () => {
    expect(parseSearchQuery("ist:leere").text).toBe("ist:leere")
  })

  it.each([
    { query: "ist:verbrauch", text: "" },
    { query: "kleber IST:Verbrauch", text: "kleber" },
  ])("reads $query as only consumables (UX-082)", ({ query, text }) => {
    expect(parseSearchQuery(query)).toMatchObject({ text, consumable: true })
  })

  it.each([
    { query: "ohne:bild", text: "" },
    { query: "kabel OHNE:Bild", text: "kabel" },
  ])("reads $query as without a photo (UX-010)", ({ query, text }) => {
    expect(parseSearchQuery(query)).toMatchObject({
      text,
      withoutLocation: false,
      withoutPhoto: true,
    })
  })

  it("round-trips together with the other filters", () => {
    const parsed = {
      text: "akku",
      categories: ["Elektro*"],
      tags: ["Bohren"],
      properties: [],
      withoutLocation: true,
      missing: true,
      usedUp: true,
      withoutPhoto: true,
      consumable: true,
    }
    const query = buildSearchQuery(parsed)
    expect(query).toBe(
      'ohne:ort ist:vermisst ist:leer ohne:bild ist:verbrauch cat:"Elektro*" tag:"Bohren" akku',
    )
    expect(parseSearchQuery(query)).toEqual(parsed)
  })
})

describe("patternToLike", () => {
  it("turns * into a wildcard", () => {
    expect(patternToLike("Elektro*")).toBe("Elektro%")
    expect(patternToLike("*technik")).toBe("%technik")
  })

  it("matches LIKE's special characters literally", () => {
    expect(patternToLike("100%_sicher\\")).toBe("100\\%\\_sicher\\\\")
  })
})

describe("wordStartRegex", () => {
  it("anchors the text at the start of a word", () => {
    expect(wordStartRegex("multi")).toBe("\\mmulti")
  })

  it("lets the words of a phrase stand apart by any space", () => {
    expect(wordStartRegex(" digital  multi ")).toBe("\\mdigital\\s+multi")
  })

  it("matches regular-expression characters literally", () => {
    expect(wordStartRegex("C++ (3.3V)")).toBe("\\mC\\+\\+\\s+\\(3\\.3V\\)")
  })
})

describe("containsLike", () => {
  it("finds the text anywhere, LIKE's special characters literally", () => {
    expect(containsLike(" 100%_sicher\\ ")).toBe("%100\\%\\_sicher\\\\%")
  })
})

describe("itemIdIn", () => {
  it.each([
    ["1585", 1585],
    [" 1585 ", 1585],
    ["#1585", 1585],
    ["ID: 1585", 1585],
    ["id 1585", 1585],
    ["ID:1585", 1585],
    ["0", null],
    ["2147483648", null],
    ["12a", null],
    ["Akku 18", null],
    ["", null],
    ["1 585", null],
  ])("%j", (text, expected) => {
    expect(itemIdIn(text)).toBe(expected)
  })
})

// UX-057
describe("property filters", () => {
  it("reads eig: filters next to the others", () => {
    expect(
      parseSearchQuery('bohrer eig:"Durchmesser: 6 mm" EIG:Gewinde tag:HSS'),
    ).toMatchObject({
      text: "bohrer",
      tags: ["HSS"],
      properties: ["Durchmesser: 6 mm", "Gewinde"],
    })
  })

  it("writes a property filter that reads back the same", () => {
    const term = propertySearchTerm("Durchmesser: 6 mm")
    expect(term).toBe('eig:"Durchmesser: 6 mm"')
    expect(parseSearchQuery(term).properties).toEqual(["Durchmesser: 6 mm"])
  })

  it("keeps a value with an inch mark in one term", () => {
    expect(
      parseSearchQuery(propertySearchTerm('Display: 2,4" TFT')).properties,
    ).toEqual(["Display: 2,4* TFT"])
  })

  it.each([
    ["Durchmesser: 6 mm", { name: "Durchmesser", value: "6 mm" }],
    ["Gewinde", { name: "Gewinde", value: null }],
    ["Gewinde:", { name: "Gewinde", value: null }],
    ["Zeit: 10:30", { name: "Zeit", value: "10:30" }],
  ])("splits %j", (filter, expected) => {
    expect(propertyFilter(filter)).toEqual(expected)
  })
})

describe("refineSearch (UX-070)", () => {
  it("replaces the text and keeps the active filters", () => {
    expect(refineSearch('ohne:ort tag:"Akku" bosch', "makita")).toBe(
      'ohne:ort tag:"Akku" makita',
    )
  })

  it("keeps the filters when the text is cleared", () => {
    expect(refineSearch('ist:vermisst cat:"Holz" brett', "")).toBe(
      'ist:vermisst cat:"Holz"',
    )
  })

  it("adds filters typed into the field, once, ignoring case", () => {
    expect(
      refineSearch('tag:"Akku" bosch', "tag:akku tag:18V ist:leer x"),
    ).toBe('ist:leer tag:"Akku" tag:"18V" x')
  })

  it("is the typed search, as typed, without active filters", () => {
    expect(refineSearch("", "Makita")).toBe("Makita")
    expect(refineSearch("bosch", "tag:akku cat:Elektro*")).toBe(
      "tag:akku cat:Elektro*",
    )
  })

  it("keeps every active filter and takes the typed text", async () => {
    const words = fc.stringMatching(/^[a-zäöü0-9]{1,8}$/)
    const filters = fc.record({
      categories: fc.array(words, { maxLength: 3 }),
      tags: fc.array(words, { maxLength: 3 }),
      properties: fc.constant<string[]>([]),
      withoutLocation: fc.boolean(),
      missing: fc.boolean(),
      usedUp: fc.boolean(),
      withoutPhoto: fc.boolean(),
      consumable: fc.boolean(),
    })
    await fc.assert(
      fc.property(filters, words, words, (active, oldText, newText) => {
        const refined = parseSearchQuery(
          refineSearch(buildSearchQuery({ ...active, text: oldText }), newText),
        )
        expect(refined.text).toBe(newText)
        expect(refined.withoutLocation).toBe(active.withoutLocation)
        expect(refined.missing).toBe(active.missing)
        expect(refined.usedUp).toBe(active.usedUp)
        expect(refined.withoutPhoto).toBe(active.withoutPhoto)
        expect(refined.consumable).toBe(active.consumable)
        expect(refined.tags).toEqual(active.tags)
        expect(refined.categories).toEqual(active.categories)
      }),
    )
  })
})
