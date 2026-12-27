import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import {
  type DiffPart,
  fieldLabel,
  inlineTexts,
  listChange,
  shownFields,
  tokenize,
  valueText,
  wordDiff,
} from "./changelogDiff"

const textOf = (parts: DiffPart[], skip: DiffPart["type"]) =>
  parts
    .filter((part) => part.type !== skip)
    .map((part) => part.text)
    .join("")

/** Texts of a few words from a small vocabulary, so they share words */
const sentence = fc
  .array(
    fc.oneof(
      fc.constantFrom("Kiste", "rot", "Regal", "3", "ä", ""),
      fc.constantFrom(" ", "  ", "\n", "\t"),
      fc.string({ maxLength: 4 }),
    ),
    { maxLength: 12 },
  )
  .map((words) => words.join(""))

describe("wordDiff", () => {
  it("gives back the old text without the added parts", async () => {
    await fc.assert(
      fc.property(sentence, sentence, (before, after) => {
        expect(textOf(wordDiff(before, after), "added")).toBe(before)
      }),
    )
  })

  it("gives back the new text without the removed parts", async () => {
    await fc.assert(
      fc.property(sentence, sentence, (before, after) => {
        expect(textOf(wordDiff(before, after), "removed")).toBe(after)
      }),
    )
  })

  it("marks nothing as changed when the texts are equal", async () => {
    await fc.assert(
      fc.property(sentence, (text) => {
        const parts = wordDiff(text, text)
        expect(parts.every((part) => part.type === "unchanged")).toBe(true)
      }),
    )
  })

  it("never puts two parts of the same type next to each other", async () => {
    await fc.assert(
      fc.property(sentence, sentence, (before, after) => {
        const parts = wordDiff(before, after)
        let previous: (typeof parts)[number] | undefined
        for (const part of parts) {
          if (previous) expect(part.type).not.toBe(previous.type)
          previous = part
        }
      }),
    )
  })

  it("keeps the words both texts share", () => {
    expect(wordDiff("rote Kiste oben", "blaue Kiste oben")).toEqual([
      { type: "removed", text: "rote" },
      { type: "added", text: "blaue" },
      { type: "unchanged", text: " Kiste oben" },
    ])
  })
})

describe("tokenize", () => {
  it("splits words from the spaces between them and loses nothing", async () => {
    expect(tokenize("Regal  A\n3")).toEqual(["Regal", "  ", "A", "\n", "3"])
    await fc.assert(
      fc.property(fc.string(), (text) => {
        expect(tokenize(text).join("")).toBe(text)
      }),
    )
  })
})

describe("shownFields", () => {
  const before = { name: "Alt", description: null, updatedAt: "x" }
  const after = { name: "Neu", tags: ["a"], searchVector: "y" }

  it.each([
    ["create", ["name", "tags"]],
    ["delete", ["name"]],
    ["update", ["name"]],
  ] as const)("%s shows %j", (changeType, fields) => {
    expect(
      shownFields(changeType, before, after, ["name", "updatedAt"]),
    ).toEqual(fields)
  })

  it("shows nothing when the entry lacks the values for its kind", () => {
    expect(shownFields("create", before, null, null)).toBeNull()
    expect(shownFields("delete", null, after, null)).toBeNull()
    expect(shownFields("update", before, after, null)).toBeNull()
  })
})

describe("valueText", () => {
  it.each([
    ["name", null, "(leer)"],
    ["name", "", "(leer)"],
    ["name", "Kiste", "Kiste"],
    ["lendable", true, "ja"],
    ["consumable", false, "nein"],
    ["tags", [], "(leer)"],
    ["tags", ["a", 2], "a, 2"],
    ["links", [{ url: "u" }], '{"url":"u"}'],
    ["maxLendingDays", 14, "14"],
    ["properties", [{ name: "Länge", value: "3 m" }], "Länge: 3 m"],
  ])("%s %j shows %j", (field, value, text) => {
    expect(valueText(field, value)).toBe(text)
  })

  it("shows stored properties of an unknown shape as they are", () => {
    expect(valueText("properties", [{ size: 3 }])).toBe('{"size":3}')
  })
})

describe("listChange", () => {
  it("splits a list into removed, kept and added values", () => {
    expect(listChange(["a", "b", 1], ["b", "c", 1])).toEqual({
      removed: ["a"],
      unchanged: ["b", "1"],
      added: ["c"],
    })
  })

  it("is null unless both sides are lists of plain values", () => {
    expect(listChange("a", ["a"])).toBeNull()
    expect(listChange([{ a: 1 }], [])).toBeNull()
  })
})

describe("inlineTexts", () => {
  it("compares short non-empty texts only", () => {
    expect(inlineTexts("a", "b")).toEqual(["a", "b"])
    expect(inlineTexts("", "b")).toBeNull()
    expect(inlineTexts("a".repeat(500), "b")).toBeNull()
    expect(inlineTexts(1, "b")).toBeNull()
  })
})

describe("fieldLabel", () => {
  it("names known fields in German and leaves others as they are", () => {
    expect(fieldLabel("description")).toBe("Beschreibung")
    expect(fieldLabel("somethingNew")).toBe("somethingNew")
  })
})
