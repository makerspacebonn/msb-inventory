import { describe, expect, it } from "vitest"
import { wayToItem } from "./wayToItem"

const aPlace = (
  id: number,
  name: string,
  marker: { x: number; y: number } | null = null,
) => ({ id, name, imagePath: `${name}.jpg`, parentLocationMarker: marker })

describe("wayToItem", () => {
  it("leads from the outside in, each marker showing the next step", () => {
    // As the item page gets it: innermost first
    const chain = [
      aPlace(3, "RS 43", { x: 70, y: 40 }),
      aPlace(2, "Hauptraum", { x: 20, y: 80 }),
      aPlace(1, "MakerSpace"),
    ]
    const steps = wayToItem(chain, {
      name: "Reflow-Ofen",
      parentLocationMarker: { x: 55, y: 35 },
    })
    expect(
      steps.map(({ location, marker, next }) => [location.name, marker, next]),
    ).toEqual([
      ["MakerSpace", { x: 20, y: 80 }, "Hauptraum"],
      ["Hauptraum", { x: 70, y: 40 }, "RS 43"],
      ["RS 43", { x: 55, y: 35 }, "Reflow-Ofen"],
    ])
  })

  it("has no marker where none was set", () => {
    const steps = wayToItem([aPlace(2, "Regal"), aPlace(1, "Raum")], {
      name: "Zange",
    })
    expect(steps.map(({ marker }) => marker)).toEqual([null, null])
  })

  it("is empty without a location", () => {
    expect(wayToItem([], { name: "Zange" })).toEqual([])
  })
})
