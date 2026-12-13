import { describe, expect, it } from "vitest"
import z from "zod/v4"
import {
  buildItemPrompt,
  itemAnswerSchema,
  withRealNulls,
} from "./aiItemPrompt"

describe("buildItemPrompt", () => {
  it("includes the tag vocabulary and forbids colors and materials", () => {
    const prompt = buildItemPrompt({
      categories: ["Messtechnik"],
      topTags: ["Arduino", "I2C"],
    })
    expect(prompt).toContain("Arduino, I2C")
    expect(prompt).toContain("Farben und Materialien")
    expect(prompt).not.toContain('"Blau"')
  })

  // AI-008
  it("asks for properties it can read, in the names other items use", () => {
    const prompt = buildItemPrompt({
      categories: [],
      topTags: [],
      propertyNames: ["Spannung", "Durchmesser"],
    })
    expect(prompt).toContain('"eigenschaften"')
    expect(prompt).toContain("Nicht raten")
    expect(prompt).toContain("Spannung, Durchmesser")
    expect(prompt).toContain("Wiederhole keine Eigenschaften")
  })

  // AI-007: few tags that help the search
  it("asks for at most five tags the text doesn't have", () => {
    const prompt = buildItemPrompt({ categories: [], topTags: [] })
    expect(prompt).toContain("Höchstens 5 Suchbegriffe")
    expect(prompt).toContain('NICHT schon in "bezeichnung"')
    expect(prompt).toContain("andere gebräuchliche Namen")
    expect(prompt).toContain("im Hintergrund")
    expect(prompt).toContain('reine Werte wie "36V"')
    expect(prompt).toContain("sehr allgemeine Wörter")
    expect(prompt).toContain("sehr spezielle Begriffe")
  })
})

describe("itemAnswerSchema", () => {
  const jsonSchema = (categories: string[]) =>
    z.toJSONSchema(itemAnswerSchema(categories))

  it("restricts the category to the existing list", () => {
    expect(jsonSchema(["Messtechnik", "Löten"]).properties).toMatchObject({
      kategorie: { enum: ["Messtechnik", "Löten"] },
    })
  })

  it("allows any category when the list is empty", () => {
    expect(jsonSchema([]).properties?.kategorie).not.toHaveProperty("enum")
  })

  it("asks whether the item is a consumable", () => {
    expect(jsonSchema([]).properties?.verbrauchsmaterial).toMatchObject({
      type: "boolean",
    })
    expect(buildItemPrompt({ categories: [], topTags: [] })).toContain(
      '"verbrauchsmaterial"',
    )
  })

  it("requires every field and allows no others, for strict mode", () => {
    const schema = jsonSchema(["Löten"])
    expect(schema.required).toEqual(Object.keys(schema.properties ?? {}))
    expect(schema.additionalProperties).toBe(false)
  })
})

describe("several pictures", () => {
  it("tells the AI that all pictures show the same item", () => {
    const prompt = buildItemPrompt({
      categories: [],
      topTags: [],
      pictureCount: 3,
    })
    expect(prompt).toContain("diese 3 Bilder")
    expect(prompt).toContain("denselben Gegenstand")
  })

  it("speaks of one picture by default", () => {
    expect(buildItemPrompt({ categories: [], topTags: [] })).toContain(
      "dieses Bild",
    )
  })
})

it("turns empty texts and the word null into null, and keeps the rest", () => {
  const answer = {
    bezeichnung: "Messschieber",
    hersteller: "PROMAT",
    modell: "",
    seriennummer: " Null ",
    kategorie: "Messtechnik",
    kategorie_neu: "null",
    zustand: "gut" as const,
    beschreibung_kurz: "",
    schlagworte: [],
    verbrauchsmaterial: false,
    links: [],
    eigenschaften: [],
    zusatzinfos: "Nullpunkt einstellbar",
  }
  expect(withRealNulls(answer)).toEqual({
    ...answer,
    modell: null,
    seriennummer: null,
    kategorie_neu: null,
  })
})
