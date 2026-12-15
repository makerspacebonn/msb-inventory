import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { itemsFor, withoutLocation } from "./hiddenLocations"

const placed = {
  id: 7,
  name: "Akkuschrauber",
  locationId: 3,
  parentLocationMarker: { id: 3, x: 50, y: 50 },
  locationName: "Werkbank 1",
  locationPath: ["Werkstatt", "Werkbank"],
}

describe("withoutLocation", () => {
  it("leaves out where the item is and keeps the rest", () => {
    expect(withoutLocation(placed)).toEqual({
      id: 7,
      name: "Akkuschrauber",
      locationId: null,
      parentLocationMarker: null,
      locationName: null,
      locationPath: null,
    })
  })

  it("empties the chain to the item", () => {
    expect(
      withoutLocation({
        id: 1,
        locationChain: [
          { id: 3, name: "Werkbank", description: null, imagePath: null },
        ],
      }),
    ).toEqual({ id: 1, locationChain: [] })
  })

  it("adds no fields the item didn't have", () => {
    expect(withoutLocation({ id: 1, name: "Zange" })).toEqual({
      id: 1,
      name: "Zange",
    })
  })
})

describe("itemsFor", () => {
  it("keeps locations for those who may see them", () => {
    expect(itemsFor(true, [placed])).toEqual([placed])
  })

  it("leaves them out for everyone else", () => {
    const [shown] = itemsFor(false, [placed])
    expect(defined(shown, "item").locationName).toBeNull()
  })
})
