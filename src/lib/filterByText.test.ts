import { describe, expect, it } from "vitest"
import { filterByText } from "./filterByText"

const list = [
  { name: "Lötkolben Weller", description: "Mit Station" },
  { name: "Lötzinn", description: null },
  { name: "Akku 18V", description: "Für den Bohrschrauber" },
]
const names = (typed: string) =>
  filterByText(list, typed).map(({ name }) => name)

describe("filterByText", () => {
  it.each([
    ["", ["Lötkolben Weller", "Lötzinn", "Akku 18V"]],
    ["  ", ["Lötkolben Weller", "Lötzinn", "Akku 18V"]],
    ["löt", ["Lötkolben Weller", "Lötzinn"]],
    ["LOT", ["Lötkolben Weller", "Lötzinn"]],
    ["station", ["Lötkolben Weller"]],
    ["löt station", ["Lötkolben Weller"]],
    ["bohr akku", ["Akku 18V"]],
    ["säge", []],
  ])("%j finds %j", (typed, found) => {
    expect(names(typed)).toEqual(found)
  })
})
