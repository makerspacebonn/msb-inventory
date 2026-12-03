import { describe, expect, it } from "vitest"
import { printerErrorMessage } from "./printerErrors"

describe("printerErrorMessage", () => {
  it.each([
    ["printer not ready", "erneut drucken"],
    ["bitmap size mismatch", "Etikettenrolle wurde gewechselt"],
    ["printer not connected", "nicht verbunden"],
    ["no paper", "keine Etiketten mehr"],
  ])("explains %j in German", (error, text) => {
    expect(printerErrorMessage(error)).toContain(text)
    expect(printerErrorMessage(error)).not.toContain(error)
  })

  it("keeps the firmware's text for errors the user can't fix", () => {
    expect(printerErrorMessage("out of memory")).toBe(
      "Der Drucker hat das Label nicht gedruckt (out of memory).",
    )
  })

  it("treats firmware text named like an object built-in as unknown", () => {
    expect(printerErrorMessage("constructor")).toBe(
      "Der Drucker hat das Label nicht gedruckt (constructor).",
    )
  })

  it("has a message when the firmware sends no error text", () => {
    expect(printerErrorMessage(undefined)).toBe(
      "Der Drucker hat das Label nicht gedruckt.",
    )
  })
})
