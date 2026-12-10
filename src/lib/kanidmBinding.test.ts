import { describe, expect, it } from "vitest"
import { mayLinkKanidm } from "./kanidmBinding"

describe("mayLinkKanidm", () => {
  it.each([
    ["an account without a Kanidm link", "new", [], true],
    ["an account already linked to this identity", "same", ["same"], true],
    ["an account linked to another identity", "new", ["old"], false],
    [
      "an account with the old and another identity",
      "new",
      ["old", "new"],
      false,
    ],
  ])("%s → %s", (_case, identity, linked, allowed) => {
    expect(mayLinkKanidm(identity, linked)).toBe(allowed)
  })
})
