import { describe, expect, it } from "vitest"
import { itemLabel, locationLabel } from "./labelContent"

describe("labelContent", () => {
  it("links an item's label to its short page, with its number", () => {
    expect(itemLabel({ id: 12, name: "Bohrer 6 mm" }, "https://x.de")).toEqual({
      url: "https://x.de/i/12",
      name: "Bohrer 6 mm",
      caption: "ID: 12",
      printedId: "12",
      fileName: "qr-12-Bohrer-6-mm",
    })
  })

  it("marks a location's label as Ort", () => {
    expect(
      locationLabel({ id: 10, name: "Werkbank 1" }, "https://x.de"),
    ).toEqual({
      url: "https://x.de/l/10",
      name: "Werkbank 1",
      caption: "Ort 10",
      printedId: "Ort 10",
      fileName: "qr-ort-10-Werkbank-1",
    })
  })
})
