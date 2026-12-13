import { describe, expect, it } from "vitest"
import { bearerToken, hashAccessToken, newAccessToken } from "./accessTokens"

describe("newAccessToken", () => {
  it("is long, random and recognizable", () => {
    const a = newAccessToken()
    expect(a).toMatch(/^msb_[\w-]{43}$/)
    expect(newAccessToken()).not.toBe(a)
  })
})

describe("hashAccessToken", () => {
  it("is the same for the same token and hides it", () => {
    const token = newAccessToken()
    expect(hashAccessToken(token)).toBe(hashAccessToken(token))
    expect(hashAccessToken(token)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashAccessToken(token)).not.toContain(token.slice(4))
  })
})

describe("bearerToken", () => {
  it.each([
    ["Bearer msb_abc", "msb_abc"],
    ["bearer   msb_abc ", "msb_abc"],
    ["Bearer other_abc", null],
    ["Basic msb_abc", null],
    ["Bearer msb_a b", null],
    ["", null],
    [null, null],
  ])("%j gives %j", (header, token) => {
    expect(bearerToken(header)).toBe(token)
  })
})
