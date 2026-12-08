import { describe, expect, it } from "vitest"
import { returnTo, safeReturnPath } from "./loginReturn"

describe("safeReturnPath", () => {
  it.each(["/", "/items/add?itemId=3", "/items?q=%22a%22#top"])(
    "keeps the app's own path %s",
    (path) => expect(safeReturnPath(path)).toBe(path),
  )

  it.each([
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "items",
    "",
    undefined,
    5,
  ])("refuses %j", (value) => expect(safeReturnPath(value)).toBeUndefined())
})

describe("returnTo", () => {
  it("returns to the current page", () => {
    expect(returnTo("/i/5")).toEqual({ redirect: "/i/5" })
  })

  it.each(["/", "/login", "/login?redirect=%2Fi%2F5", "/sso/kanidm"])(
    "needs no return to %s",
    (href) => expect(returnTo(href)).toEqual({}),
  )
})
