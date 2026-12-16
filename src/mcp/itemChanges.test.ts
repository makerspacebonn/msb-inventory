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
    lendable: true,
    morestuff: null,
    links: [
      { url: "https://example.com/a.pdf", name: "", type: "manual" as const },
    ],
    properties: [{ name: "Spannung", value: "18 V" }],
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

  // UX-057
  it("keeps the properties when none are sent, replaces all when sent", () => {
    expect(changedItemData(aSavedItem(), {}).properties).toEqual([
      { name: "Spannung", value: "18 V" },
    ])
    expect(
      changedItemData(aSavedItem(), {
        properties: [{ name: " Bohrfutter", value: "13 mm" }],
      }).properties,
    ).toEqual([{ name: "Bohrfutter", value: "13 mm" }])
  })

  it("refuses the same property twice, as the form does", () => {
    expect(() =>
      changedItemData(aSavedItem(), {
        properties: [
          { name: "Spannung", value: "18 V" },
          { name: "spannung", value: "12 V" },
        ],
      }),
    ).toThrow("properties: Jede Eigenschaft nur einmal: spannung")
  })

  // LEND-002 rules can be set by an assistant too
  it("keeps whether it can be lent unless that is sent", () => {
    expect(changedItemData(aSavedItem({ lendable: false }), {}).lendable).toBe(
      false,
    )
    expect(
      changedItemData(aSavedItem(), { consumable: true, lendable: false }),
    ).toMatchObject({ consumable: true, lendable: false })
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
