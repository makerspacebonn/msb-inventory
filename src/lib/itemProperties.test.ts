import { describe, expect, it } from "vitest"
import {
  MAX_ITEM_PROPERTIES,
  propertiesSchema,
  propertyText,
  repeatedNames,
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
