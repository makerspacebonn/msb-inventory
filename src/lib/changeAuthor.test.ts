import { describe, expect, it } from "vitest"
import { changeAuthor } from "./changeAuthor"

describe("changeAuthor", () => {
  it.each([
    ["an account", "u1", "Ada", "Ada"],
    ["a deleted account", "u1", null, "Gelöschter Benutzer"],
    ["the former shared login", "admin", null, "Admin"],
    ["a migration", "migration", null, "Migration"],
    ["nobody", null, null, null],
  ])("names %s", (_, userId, name, shown) => {
    expect(changeAuthor(userId, name)).toBe(shown)
  })
})
