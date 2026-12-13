import { describe, expect, it } from "vitest"
import { changedItemData, newItemData } from "./itemChanges"

function aSavedItem(
  overrides: Partial<Parameters<typeof changedItemData>[0]> = {},
) {
  return {
    id: 7,
    name: "Bohrmaschine",
    description: "Mit 18V Akku",
    locationId: 3,
    tags: ["Werkzeug"],
    manufacturer: "Makita",
    model: null,
    category: "Elektrowerkzeug",
    consumable: false,
    morestuff: null,
    links: [
      { url: "https://example.com/a.pdf", name: "", type: "manual" as const },
    ],
    ...overrides,
  }
}

describe("newItemData", () => {
  it("checks a new item like the form does", () => {
    expect(
      newItemData({
        name: "Lötkolben",
        tags: ["Löten"],
        links: [{ url: "example.com/anleitung", type: "manual" }],
      }),
    ).toEqual({
      name: "Lötkolben",
      tags: ["Löten"],
      links: [
        { url: "https://example.com/anleitung", type: "manual", name: "" },
      ],
    })
  })

  it.each(["", "   "])("refuses the name %j, as the form does", (name) => {
    expect(() => newItemData({ name })).toThrow(
      "name: Muss mindestens einen Buchstaben haben!",
    )
  })

  it("takes the spaces around a name away", () => {
    expect(newItemData({ name: "  Lötkolben " }).name).toBe("Lötkolben")
  })
})

describe("changedItemData", () => {
  it("keeps what wasn't sent", () => {
    const data = changedItemData(aSavedItem(), { description: "Neu" })
    expect(data).toMatchObject({
      id: 7,
      name: "Bohrmaschine",
      description: "Neu",
      tags: ["Werkzeug"],
      category: "Elektrowerkzeug",
      locationId: 3,
    })
    expect(data.model).toBeUndefined()
    expect(data).not.toHaveProperty("parentLocationMarker")
  })

  it("keeps the links when none are sent", () => {
    expect(changedItemData(aSavedItem(), {}).links).toEqual([
      { url: "https://example.com/a.pdf", name: "", type: "manual" },
    ])
  })

  it("replaces all links when links are sent", () => {
    const data = changedItemData(aSavedItem(), {
      links: [{ url: "https://shop.example", type: "shop", name: "Händler" }],
    })
    expect(data.links).toEqual([
      { url: "https://shop.example", type: "shop", name: "Händler" },
    ])
  })

  it.each([
    ["moved elsewhere", 4, { parentLocationMarker: null }],
    ["sent the same location", 3, {}],
  ])("drops the photo spot only when %s", (_, locationId, marker) => {
    const data = changedItemData(aSavedItem(), { locationId })
    expect(data.locationId).toBe(locationId)
    if ("parentLocationMarker" in marker) {
      expect(data.parentLocationMarker).toBeNull()
    } else {
      expect(data).not.toHaveProperty("parentLocationMarker")
    }
  })
})
