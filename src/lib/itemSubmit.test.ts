import { describe, expect, it } from "vitest"
import type { Item } from "@/src/app/types"
import type { ItemSuggestion } from "./aiItemPrompt"
import { AppError } from "./errors"
import type { ItemFormData } from "./itemSchema"
import {
  categorySuggestion,
  chosenLocation,
  consumableSuggestion,
  hasUnseenItems,
  itemFormDefaults,
  type SubmitMeta,
  savedMessage,
  saveInput,
  similarItemsQuery,
  stepAfterSaveError,
  submitSteps,
} from "./itemSubmit"
import { DEFAULT_LENDING_DAYS } from "./lending"

function anItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 7,
    name: "Akkuschrauber",
    description: "18 V",
    locationId: 3,
    imagePath: "a.jpg",
    extraImagePaths: ["b.jpg"],
    tags: ["werkzeug"],
    manufacturer: "Makita",
    model: "DDF484",
    category: "Werkzeug",
    links: null,
    properties: [],
    morestuff: null,
    missingSince: null,
    consumable: false,
    usedUpSince: null,
    orderedSince: null,
    orderedBy: null,
    reorderNote: null,
    lendable: true,
    maxLendingDays: 14,
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: null,
    ...overrides,
  }
}

function aSuggestion(overrides: Partial<ItemSuggestion> = {}): ItemSuggestion {
  return {
    bezeichnung: "Heißklebepistole",
    hersteller: null,
    modell: null,
    seriennummer: null,
    kategorie: "Werkzeug",
    kategorie_neu: null,
    zustand: "gut",
    beschreibung_kurz: "Klebt mit Heißkleber",
    schlagworte: [],
    verbrauchsmaterial: false,
    links: [],
    eigenschaften: [],
    zusatzinfos: null,
    knownPropertyNames: [],
    ...overrides,
  }
}

function formValues(overrides: Partial<ItemFormData> = {}): ItemFormData {
  return { ...itemFormDefaults(null), name: "Säge", ...overrides }
}

describe("itemFormDefaults", () => {
  it("starts a new item lendable for the usual time, with nothing filled in", () => {
    expect(itemFormDefaults(null)).toEqual({
      id: undefined,
      name: "",
      description: undefined,
      pictures: [],
      tags: [],
      manufacturer: undefined,
      model: undefined,
      category: undefined,
      consumable: false,
      lendable: true,
      maxLendingDays: DEFAULT_LENDING_DAYS,
      links: [],
      properties: [],
      morestuff: undefined,
    })
  })

  it("fills in an existing item, its pictures main one first", () => {
    const defaults = itemFormDefaults(anItem())
    expect(defaults).toMatchObject({
      id: 7,
      name: "Akkuschrauber",
      description: "18 V",
      pictures: [{ path: "a.jpg" }, { path: "b.jpg" }],
      tags: ["werkzeug"],
      manufacturer: "Makita",
      maxLendingDays: 14,
    })
  })

  it.each<[string, Partial<Item>, Partial<ItemFormData>]>([
    [
      "empty texts",
      { description: null, morestuff: null },
      { description: undefined, morestuff: undefined },
    ],
    [
      "no lending limit chosen",
      { maxLendingDays: null },
      { maxLendingDays: null },
    ],
    ["no tags", { tags: null }, { tags: [] }],
  ])("keeps an existing item's %s", (_, item, expected) => {
    expect(itemFormDefaults(anItem(item))).toMatchObject(expected)
  })

  it("gives older links without a kind one (UX-059)", () => {
    const item = anItem({
      links: [{ url: "https://youtu.be/abc", name: "Einführung", type: "" }],
    })
    expect(itemFormDefaults(item).links).toEqual([
      { url: "https://youtu.be/abc", name: "Einführung", type: "video" },
    ])
  })
})

describe("submitSteps", () => {
  const location = { locationId: 4, parentLocationMarker: null }
  it.each<[string, boolean, SubmitMeta, boolean, boolean]>([
    ["a new item first", false, {}, true, true],
    [
      "a new item after the similar items",
      false,
      { similarChecked: true },
      false,
      true,
    ],
    [
      "a new item without a location",
      false,
      { skipLocation: true },
      true,
      false,
    ],
    ["a new item with its location", false, { location }, false, false],
    ["an edited item", true, {}, false, false],
  ])("%s", (_, isEditing, meta, checkSimilar, chooseLocation) => {
    expect(submitSteps(isEditing, meta)).toEqual({
      checkSimilar,
      chooseLocation,
    })
  })
})

describe("saveInput", () => {
  it("saves the form's values with the chosen location", () => {
    const meta = { location: chosenLocation(4, { x: 0.2, y: 0.7 }) }
    expect(saveInput(formValues(), meta)).toMatchObject({
      name: "Säge",
      locationId: 4,
      parentLocationMarker: { id: 1, x: 0.2, y: 0.7 },
    })
  })

  it("saves without a location when none was chosen", () => {
    const saved = saveInput(formValues(), { skipLocation: true })
    expect(saved.locationId).toBeUndefined()
  })

  it("refuses what the form's checks would refuse", () => {
    expect(() => saveInput(formValues({ name: "" }), {})).toThrow()
  })
})

describe("chosenLocation", () => {
  it.each([
    ["with a marker", { x: 0.5, y: 0.25 }, { id: 1, x: 0.5, y: 0.25 }],
    ["without a marker", null, null],
  ])("places the item %s", (_, marker, parentLocationMarker) => {
    expect(chosenLocation(9, marker)).toEqual({
      locationId: 9,
      parentLocationMarker,
    })
  })
})

describe("after saving", () => {
  it.each([
    ["too large", new AppError("TOO_LARGE", "Zu groß"), "form"],
    ["another app error", new AppError("UNAUTHORIZED", "Abgemeldet"), null],
    ["an unexpected error", new Error("kaputt"), null],
  ])("a save that failed as %s goes to %s", (_, error, step) => {
    expect(stepAfterSaveError(error)).toBe(step)
  })

  it.each([
    [true, "Item aktualisiert"],
    [false, "Item erstellt"],
  ])("editing %s says %s", (isEditing, message) => {
    expect(savedMessage(isEditing)).toBe(message)
  })
})

describe("similarItemsQuery", () => {
  it.each([
    ["the name entered", "  Säge ", null, "Säge"],
    [
      "the AI's name when none was entered",
      "  ",
      aSuggestion(),
      "Heißklebepistole",
    ],
    ["nothing without either", "", null, ""],
  ])("looks up %s", (_, name, ai, expected) => {
    expect(similarItemsQuery(name, ai).name).toBe(expected)
  })

  it("adds what the AI saw, if it looked", () => {
    expect(similarItemsQuery("Säge", null).description).toBeNull()
    expect(similarItemsQuery("Säge", aSuggestion()).description).toMatchObject({
      name: "Heißklebepistole",
    })
  })
})

describe("hasUnseenItems", () => {
  it.each([
    ["none shown yet", [1, 2], [], true],
    ["one new", [1, 2], [1], true],
    ["all shown", [1, 2], [1, 2], false],
    ["no items", [], [], false],
  ])("%s", (_, ids, seen, expected) => {
    const items = ids.map((id) => ({ id }))
    expect(hasUnseenItems(items, new Set(seen))).toBe(expected)
  })
})

describe("categorySuggestion", () => {
  it.each([
    ["no analysis", null, undefined, undefined],
    ["a category from the list", aSuggestion(), "Werkzeug", "Werkzeug"],
    [
      "a new category",
      aSuggestion({ kategorie_neu: "Klebetechnik" }),
      "Klebetechnik",
      "Neue Kategorie: Klebetechnik",
    ],
  ])("%s", (_, ai, value, label) => {
    expect(categorySuggestion(ai)).toEqual({ value, label })
  })
})

describe("consumableSuggestion", () => {
  it.each([
    ["the AI says so and it isn't set", true, false, "Verbrauchsmaterial"],
    ["it is set already", true, true, null],
    ["the AI doesn't say so", false, false, null],
  ])("when %s", (_, verbrauchsmaterial, isConsumable, expected) => {
    const ai = aSuggestion({ verbrauchsmaterial })
    expect(consumableSuggestion(ai, isConsumable)).toBe(expected)
  })

  it("suggests nothing without an analysis", () => {
    expect(consumableSuggestion(null, false)).toBeNull()
  })
})
