import { describe, expect, it } from "vitest"
import { labelTarget } from "./labelScan"

describe("labelTarget", () => {
  it.each([
    ["https://inventar.example/i/1585", { kind: "item", id: 1585 }],
    ["http://alt.example:3000/i/7/", { kind: "item", id: 7 }],
    [" https://inventar.example/l/42 ", { kind: "location", id: 42 }],
  ])("opens what %s points to", (scanned, target) => {
    expect(labelTarget(scanned)).toEqual(target)
  })

  it.each([
    "1585",
    "https://inventar.example/items/1585",
    "https://inventar.example/i/abc",
    "https://inventar.example/i/1/edit",
    "https://inventar.example/i/12345678901",
    "kein Link",
  ])("ignores %s", (scanned) => {
    expect(labelTarget(scanned)).toBeNull()
  })
})
