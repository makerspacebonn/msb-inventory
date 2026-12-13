import { describe, expect, it } from "vitest"
import {
  buildCanonicalSpellings,
  cleanTags,
  isStopTag,
  MAX_SUGGESTED_TAGS,
  mentions,
  suggestedTags,
} from "./tagRules"

describe("isStopTag", () => {
  it("matches colors, materials and generic words case-insensitively", () => {
    expect(isStopTag("Schwarz")).toBe(true)
    expect(isStopTag(" metall ")).toBe(true)
    expect(isStopTag("DIY")).toBe(true)
    expect(isStopTag("Elektronikzubehör")).toBe(true)
    expect(isStopTag("Elektronikkabel")).toBe(false)
    expect(isStopTag("Arduino")).toBe(false)
  })
})

describe("buildCanonicalSpellings", () => {
  it("picks the most used spelling per tag", () => {
    const canonical = buildCanonicalSpellings([
      "E-Block",
      "E-BLOCK",
      "E-Block",
      "Dupont",
    ])
    expect(canonical.get("e-block")).toBe("E-Block")
    expect(canonical.get("dupont")).toBe("Dupont")
  })
})

describe("cleanTags", () => {
  it("removes stop tags and tags that repeat other fields", () => {
    expect(
      cleanTags(["Werkzeug", "Blau", "Makita", "Akku", "Bohren"], {
        redundant: ["Elektrowerkzeug", "Makita"],
      }),
    ).toEqual(["Akku", "Bohren"])
  })

  it("unifies spellings and drops duplicates, keeping order", () => {
    const canonical = new Map([["e-block", "E-Block"]])
    expect(
      cleanTags(["E-BLOCK", "Sensor", "e-block", " Sensor "], { canonical }),
    ).toEqual(["E-Block", "Sensor"])
  })
})

describe("suggestedTags", () => {
  const options = {
    text: "Digitaler Messschieber. Misst Längen und Tiefen auf 0,01 mm genau.",
    redundant: ["Messtechnik", "Mitutoyo", null],
    existing: new Map([
      ["arduino", "Arduino"],
      ["längenmessung", "Längenmessung"],
    ]),
    synonymGroups: [["Messschieber", "Schieblehre"]],
  }

  it.each([
    ["bare values", ["36V", "320", "5 mm", "2,5A", "0.01mm"]],
    ["words of the text", ["messschieber", "Tiefen", "Längen und Tiefen"]],
    ["synonyms of words in the text", ["Schieblehre"]],
    [
      "colors, generic words and other fields",
      [
        "Schwarz",
        "Werkzeug",
        "Werkstatt",
        "Handwerk",
        "Elektrotechnik",
        "Mitutoyo",
      ],
    ],
  ])("drops %s", (_, tags) => {
    expect(suggestedTags(tags, options)).toEqual([])
  })

  it("keeps other names and terms the text lacks", () => {
    expect(suggestedTags(["Messlehre", "Feinmessung"], options)).toEqual([
      "Messlehre",
      "Feinmessung",
    ])
  })

  it("puts tags the inventory uses first, in their spelling", () => {
    expect(
      suggestedTags(["Feinmessung", "längenmessung", "arduino"], options),
    ).toEqual(["Längenmessung", "Arduino", "Feinmessung"])
  })

  it(`keeps at most ${MAX_SUGGESTED_TAGS}`, () => {
    const many = ["A1", "B1", "C1", "D1", "E1", "F1", "G1"].map(
      (t) => `Tag${t}`,
    )
    expect(suggestedTags(many, options)).toHaveLength(MAX_SUGGESTED_TAGS)
  })

  it("keeps compound words that only contain a word of the text", () => {
    expect(suggestedTags(["Messschieberset"], options)).toEqual([
      "Messschieberset",
    ])
  })
})

describe("mentions", () => {
  it.each([
    ["Akku-Bohrschrauber 18V", "akku", true],
    ["Akkuschrauber", "Akku", false],
    ["USB-C Kabel, 2 m", "usb-c", true],
    ["Raspberry  Pi 4", "Raspberry Pi", true],
  ])("%j has %j: %s", (text, phrase, expected) => {
    expect(mentions(text, phrase)).toBe(expected)
  })
})
