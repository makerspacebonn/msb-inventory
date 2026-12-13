import { describe, expect, it } from "vitest"
import {
  alsoSearched,
  expandSearchText,
  MAX_GROUP_WORDS,
  synonymWordsSchema,
  wordsInOtherGroups,
} from "./synonyms"

const DREHER = ["Schraubendreher", "Schraubenzieher"]
const VOLT = ["36 V", "36V", "36 Volt"]

describe("synonymWordsSchema", () => {
  it.each([
    ["Schieblehre, Messschieber", ["Schieblehre", "Messschieber"]],
    ["  36   V ,36V\n36 Volt ", ["36 V", "36V", "36 Volt"]],
    ["Akku, akku, AKKU, Batterie", ["Akku", "Batterie"]],
    [
      ["Steckbrett", " Breadboard ", ""],
      ["Steckbrett", "Breadboard"],
    ],
  ])("reads %j", (value, words) => {
    expect(synonymWordsSchema.parse(value)).toEqual(words)
  })

  it.each([
    ["Akku", "Mindestens zwei"],
    ["Akku, akku", "Mindestens zwei"],
    [",,", "Mindestens zwei"],
    [
      Array.from({ length: MAX_GROUP_WORDS + 1 }, (_, i) => `W${i}`),
      "Höchstens",
    ],
  ])("refuses %j", (value, message) => {
    const result = synonymWordsSchema.safeParse(value)
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain(message)
  })
})

describe("wordsInOtherGroups", () => {
  it("finds words another group has, regardless of case", () => {
    expect(
      wordsInOtherGroups(["schraubenzieher", "Dreher"], [DREHER, VOLT]),
    ).toEqual(["schraubenzieher"])
  })

  it("finds none without other groups", () => {
    expect(wordsInOtherGroups(DREHER, [])).toEqual([])
  })
})

describe("expandSearchText", () => {
  it.each([
    [
      "Schraubenzieher klein",
      [
        { text: "Schraubenzieher", alternatives: ["Schraubendreher"] },
        { text: "klein", alternatives: [] },
      ],
    ],
    [
      "akku 36 v",
      [
        { text: "akku", alternatives: [] },
        { text: "36 v", alternatives: ["36V", "36 Volt"] },
      ],
    ],
    // The longest phrase wins: "36 Volt", not "36" and "Volt"
    ["36 Volt", [{ text: "36 Volt", alternatives: ["36 V", "36V"] }]],
    // Whole words only
    ["Schraubenzieherset", [{ text: "Schraubenzieherset", alternatives: [] }]],
    ["36", [{ text: "36", alternatives: [] }]],
  ])("splits %j", (text, terms) => {
    expect(expandSearchText(text, [DREHER, VOLT])).toEqual(terms)
  })

  it("names the other words a search looks for", () => {
    expect(
      alsoSearched(expandSearchText("schraubenzieher 36V", [DREHER, VOLT])),
    ).toEqual(["Schraubendreher", "36 V", "36 Volt"])
  })

  it("keeps every word of the search text, in order", () => {
    // Every sequence of up to four of these words
    const vocabulary = ["Schraubenzieher", "36", "V", "Volt", "klein"]
    const sequences = (length: number): string[][] =>
      length === 0
        ? [[]]
        : sequences(length - 1).flatMap((rest) =>
            vocabulary.map((word) => [...rest, word]),
          )
    for (const words of [1, 2, 3, 4].flatMap(sequences)) {
      const terms = expandSearchText(words.join("  "), [DREHER, VOLT])
      expect(terms.map(({ text }) => text).join(" ")).toBe(words.join(" "))
    }
  })
})
