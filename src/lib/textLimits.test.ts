import { describe, expect, it } from "vitest"
import { itemSchema } from "./itemSchema"
import {
  checkLocationTexts,
  MAX_LINE_LENGTH,
  MAX_TEXT_LENGTH,
} from "./textLimits"

const line = "x".repeat(MAX_LINE_LENGTH)
const text = "x".repeat(MAX_TEXT_LENGTH)

describe("item texts", () => {
  it("may be as long as the limit", () => {
    const item = {
      name: line,
      description: text,
      tags: [line],
      manufacturer: line,
      model: line,
      category: line,
      morestuff: text,
    }
    expect(itemSchema.safeParse(item).success).toBe(true)
  })

  it.each([
    ["name", `${line}x`, "500"],
    ["description", `${text}x`, "50.000"],
    ["tags", ["ok", `${line}x`], "500"],
    ["manufacturer", `${line}x`, "500"],
    ["model", `${line}x`, "500"],
    ["category", `${line}x`, "500"],
    ["morestuff", `${text}x`, "50.000"],
  ])("report a too long %s at its field", (field, value, limit) => {
    const result = itemSchema.safeParse({ name: "Item", [field]: value })
    expect(result.error?.issues).toMatchObject([
      {
        path: [field],
        message: `Zu lang: höchstens ${limit} Zeichen. Bitte kürze den Text.`,
      },
    ])
  })
})

describe("checkLocationTexts", () => {
  it("accepts texts up to the limit, and none", () => {
    checkLocationTexts({ name: line, description: text })
    checkLocationTexts({})
  })

  it.each([
    [{ name: `${line}x` }, "Der Name ist zu lang: höchstens 500 Zeichen."],
    [
      { description: `${text}x` },
      "Die Beschreibung ist zu lang: höchstens 50.000 Zeichen.",
    ],
  ])("names the text that is too long", (texts, message) => {
    expect(() => checkLocationTexts(texts)).toThrow(message)
  })
})
