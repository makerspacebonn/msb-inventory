import { describe, expect, it } from "vitest"
import { canHide, toggleHidden } from "./hiddenSeries"

const KEYS = ["create", "update", "delete"]

describe("toggleHidden", () => {
  it.each([
    ["hides a visible line", [], "update", ["update"]],
    ["shows a hidden line again", ["update"], "update", []],
    ["hides a second line", ["update"], "delete", ["delete", "update"]],
    [
      "keeps the last visible line",
      ["update", "delete"],
      "create",
      ["delete", "update"],
    ],
    ["ignores an unknown key", [], "other", []],
  ])("%s", (_, hidden, key, expected) => {
    const next = toggleHidden(new Set(hidden), key, KEYS)
    expect([...next].sort()).toEqual(expected)
  })

  it("leaves the given set unchanged", () => {
    const hidden = new Set(["update"])
    toggleHidden(hidden, "delete", KEYS)
    expect([...hidden]).toEqual(["update"])
  })
})

describe("canHide", () => {
  it.each([
    [[], "create", true],
    [["update", "delete"], "create", false],
    [["update"], "update", false],
  ])("hidden %j, %s: %s", (hidden, key, expected) => {
    expect(canHide(new Set(hidden), key, KEYS)).toBe(expected)
  })
})
