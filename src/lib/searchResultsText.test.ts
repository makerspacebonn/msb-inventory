import { describe, expect, it } from "vitest"
import {
  allResultsText,
  placeText,
  resultsAnnouncement,
} from "./searchResultsText"

describe("allResultsText", () => {
  it.each([
    [null, "Alle Ergebnisse anzeigen"],
    [0, "Alle Ergebnisse anzeigen"],
    [1, "1 Ergebnis anzeigen"],
    [74, "Alle 74 Ergebnisse anzeigen"],
    [100, "Alle 100+ Ergebnisse anzeigen"],
  ])("for %s results: %s", (count, text) => {
    expect(allResultsText(count)).toBe(text)
  })
})

describe("resultsAnnouncement", () => {
  it.each([
    [0, "Keine Ergebnisse"],
    [1, "1 Ergebnis"],
    [6, "6 Ergebnisse"],
    [100, "Mehr als 99 Ergebnisse"],
  ])("for %s results: %s", (count, text) => {
    expect(resultsAnnouncement(count)).toBe(text)
  })
})

describe("placeText", () => {
  it("joins the path from the top", () => {
    expect(placeText("Box 67", ["Werkstatt", "Regal 3"])).toBe(
      "Werkstatt › Regal 3 › Box 67",
    )
  })

  it("is the name alone at the top level", () => {
    expect(placeText("Werkstatt", [])).toBe("Werkstatt")
    expect(placeText("Werkstatt", undefined)).toBe("Werkstatt")
  })

  it("is nothing without a location", () => {
    expect(placeText(null, ["Werkstatt"])).toBeNull()
  })
})
