import { describe, expect, it } from "vitest"
import { mayManageLendings, requireLendingAdmin } from "./access"

describe("mayManageLendings", () => {
  it.each([
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [true, true, true],
  ])("admin %s, lending right %s → %s", (isAdmin, hasLendingRight, may) => {
    expect(mayManageLendings({ isAdmin, hasLendingRight })).toBe(may)
  })
})

describe("requireLendingAdmin", () => {
  it.each([
    [{ isLoggedIn: false }, "UNAUTHORIZED"],
    [{ isLoggedIn: true, canManageLendings: false }, "FORBIDDEN"],
  ])("refuses %j", (access, code) => {
    expect(() => requireLendingAdmin(access)).toThrow(
      expect.objectContaining({ code }),
    )
  })

  it("lets lending admins through", () => {
    expect(() =>
      requireLendingAdmin({ isLoggedIn: true, canManageLendings: true }),
    ).not.toThrow()
  })
})
