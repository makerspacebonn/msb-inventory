import { describe, expect, it } from "vitest"
import {
  MAX_ITEM_PROPERTIES,
  MAX_SUGGESTED_PROPERTIES,
  propertiesSchema,
  propertyText,
  repeatedNames,
  suggestedProperties,
  usageOf,
  valuesFor,
  withSuggestedProperties,
} from "./itemProperties"

const messages = (input: unknown) =>
  propertiesSchema.safeParse(input).error?.issues.map((i) => i.message) ?? []

describe("propertiesSchema", () => {
  it("keeps name and value without the spaces around them", () => {
    expect(
      propertiesSchema.parse([{ name: " Durchmesser ", value: "6 mm " }]),
    ).toEqual([{ name: "Durchmesser", value: "6 mm" }])
  })

  it.each([
    [{ name: "", value: "6 mm" }, "Bitte einen Namen eingeben"],
    [{ name: "Durchmesser", value: "  " }, "Bitte einen Wert eingeben"],
  ])("refuses %j", (property, message) => {
    expect(messages([property]).join()).toContain(message)
  })

  it("refuses the same name twice, ignoring case", () => {
    expect(
      messages([
        { name: "RAM", value: "8 GB" },
        { name: "ram", value: "16 GB" },
      ]),
    ).toEqual(["Jede Eigenschaft nur einmal: ram"])
  })

  it(`allows at most ${MAX_ITEM_PROPERTIES}`, () => {
    const many = Array.from({ length: MAX_ITEM_PROPERTIES + 1 }, (_, i) => ({
      name: `Eigenschaft ${i}`,
      value: "x",
    }))
    expect(messages(many)).toEqual([
      `Höchstens ${MAX_ITEM_PROPERTIES} Eigenschaften`,
    ])
  })
})

describe("repeatedNames", () => {
  it("is empty when every name is different", () => {
    expect(
      repeatedNames([
        { name: "RAM", value: "8 GB" },
        { name: "Betriebssystem", value: "Linux" },
      ]),
    ).toEqual([])
  })
})

it("writes a property as name and value", () => {
  expect(propertyText({ name: "Durchmesser", value: "6 mm" })).toBe(
    "Durchmesser: 6 mm",
  )
})

describe("suggestedProperties", () => {
  const known = ["Spannung", "Durchmesser", "spannung"]

  it("uses the spelling other items have, most used first", () => {
    expect(
      suggestedProperties([{ name: " SPANNUNG ", wert: " 18 V" }], known),
    ).toEqual([{ name: "Spannung", value: "18 V" }])
  })

  it.each([null, "", " ", "null", "unbekannt", "k.A.", "n/a", "-", "?"])(
    "drops the value %j",
    (wert) => {
      expect(suggestedProperties([{ name: "Gewicht", wert }], known)).toEqual(
        [],
      )
    },
  )

  it("keeps each name once and new names as written", () => {
    expect(
      suggestedProperties(
        [
          { name: "Bohrfutter", wert: "13 mm" },
          { name: "bohrfutter", wert: "10 mm" },
          { name: "", wert: "x" },
        ],
        known,
      ),
    ).toEqual([{ name: "Bohrfutter", value: "13 mm" }])
  })

  it(`keeps at most ${MAX_SUGGESTED_PROPERTIES}`, () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      name: `Wert ${i}`,
      wert: "1",
    }))
    expect(suggestedProperties(many, known)).toHaveLength(
      MAX_SUGGESTED_PROPERTIES,
    )
  })
})

describe("withSuggestedProperties", () => {
  it("adds only names not entered yet, keeping entered values", () => {
    expect(
      withSuggestedProperties(
        [{ name: "Spannung ", value: "12 V" }],
        [
          { name: "spannung", value: "18 V" },
          { name: "Bohrfutter", value: "13 mm" },
        ],
      ),
    ).toEqual([
      { name: "Spannung ", value: "12 V" },
      { name: "Bohrfutter", value: "13 mm" },
    ])
  })
})

describe("usageOf", () => {
  it("orders names and values by use, in their most used spelling", () => {
    expect(
      usageOf([
        { name: "RAM", value: "8 GB", uses: 1 },
        { name: "ram", value: "16 GB", uses: 2 },
        { name: "RAM", value: "16 gb", uses: 1 },
        { name: "Durchmesser", value: "6 mm", uses: 5 },
        { name: "RAM", value: "4 GB", uses: 2 },
      ]),
    ).toEqual([
      { name: "RAM", values: ["16 GB", "4 GB", "8 GB"] },
      { name: "Durchmesser", values: ["6 mm"] },
    ])
  })
})

describe("valuesFor", () => {
  const usage = [{ name: "Betriebssystem", values: ["Linux", "Windows 11"] }]

  it.each([
    ["Betriebssystem", ["Linux", "Windows 11"]],
    [" betriebssystem ", ["Linux", "Windows 11"]],
    ["Farbe", []],
  ])("for %j: %j", (name, values) => {
    expect(valuesFor(usage, name)).toEqual(values)
  })
})
