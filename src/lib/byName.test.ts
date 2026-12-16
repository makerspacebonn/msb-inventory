import { describe, expect, it } from "vitest"
import { byName } from "./byName"

const names = (list: { name: string }[]) => list.map(({ name }) => name)
const named = (...list: string[]) => list.map((name) => ({ name }))

describe("byName", () => {
  it("puts numbers in their order", () => {
    expect(names(byName(named("Box 10", "Box 9", "Box 100")))).toEqual([
      "Box 9",
      "Box 10",
      "Box 100",
    ])
  })

  it("ignores case and treats umlauts like their letter", () => {
    expect(names(byName(named("Zange", "ätzend", "Akku", "bohrer")))).toEqual([
      "Akku",
      "ätzend",
      "bohrer",
      "Zange",
    ])
  })

  it("leaves the given list as it was", () => {
    const list = named("b", "a")
    byName(list)
    expect(names(list)).toEqual(["b", "a"])
  })
})
