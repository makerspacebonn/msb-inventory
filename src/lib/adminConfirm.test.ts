import { describe, expect, it } from "vitest"
import {
  ADMIN_CONFIRM_MINUTES,
  adminCheck,
  idTokenIssuedAt,
  roleFromIdToken,
} from "./adminConfirm"

const NOW = new Date("2026-12-09T12:00:00.000Z")
const MINUTE = 60 * 1000
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * MINUTE)

const aCheck = (overrides: Partial<Parameters<typeof adminCheck>[0]> = {}) =>
  adminCheck({
    role: "admin",
    kanidmInUse: true,
    devLogin: false,
    kanidmConfirmedAt: minutesAgo(1),
    now: NOW,
    ...overrides,
  })

const anIdToken = (claims: Record<string, unknown>) =>
  [
    Buffer.from('{"alg":"ES256"}').toString("base64url"),
    Buffer.from(JSON.stringify(claims)).toString("base64url"),
    "signature",
  ].join(".")

const seconds = (date: Date) => Math.floor(date.getTime() / 1000)

describe("adminCheck", () => {
  it("leaves members who aren't admins alone", () => {
    expect(aCheck({ role: "user" })).toBe("not-admin")
    expect(aCheck({ role: null })).toBe("not-admin")
  })

  it("trusts an admin Kanidm confirmed recently", () => {
    expect(
      aCheck({ kanidmConfirmedAt: minutesAgo(ADMIN_CONFIRM_MINUTES - 0.1) }),
    ).toBe("admin")
  })

  it("asks Kanidm again once the last confirmation is too old", () => {
    expect(
      aCheck({ kanidmConfirmedAt: minutesAgo(ADMIN_CONFIRM_MINUTES) }),
    ).toBe("confirm")
    expect(aCheck({ kanidmConfirmedAt: minutesAgo(60 * 24 * 7) })).toBe(
      "confirm",
    )
  })

  it("doesn't trust an admin role Kanidm never confirmed", () => {
    expect(aCheck({ kanidmConfirmedAt: null })).toBe("not-admin")
  })

  it("keeps the dev login's admin, which has no Kanidm account", () => {
    expect(aCheck({ kanidmConfirmedAt: null, devLogin: true })).toBe("admin")
  })

  it("keeps the stored role where Kanidm isn't set up (tests)", () => {
    expect(aCheck({ kanidmInUse: false, kanidmConfirmedAt: null })).toBe(
      "admin",
    )
  })
})

describe("roleFromIdToken", () => {
  const requestedAt = NOW
  const fresh = seconds(NOW) + 1

  it("makes members of the admin group admins", () => {
    const token = anIdToken({ iat: fresh, groups: ["zeug-admin@idm", "x"] })
    expect(roleFromIdToken(token, "zeug-admin@idm", requestedAt)).toBe("admin")
  })

  it("makes everyone else a member", () => {
    const token = anIdToken({ iat: fresh, groups: ["makers"] })
    expect(roleFromIdToken(token, "zeug-admin@idm", requestedAt)).toBe("user")
    const noGroups = anIdToken({ iat: fresh })
    expect(roleFromIdToken(noGroups, "zeug-admin@idm", requestedAt)).toBe(
      "user",
    )
  })

  it("accepts a token issued shortly before the request, clocks differ", () => {
    const token = anIdToken({
      iat: seconds(NOW) - 30,
      groups: ["zeug-admin@idm"],
    })
    expect(roleFromIdToken(token, "zeug-admin@idm", requestedAt)).toBe("admin")
  })

  it("refuses the old token from the login, which says nothing about now", () => {
    const token = anIdToken({
      iat: seconds(minutesAgo(20)),
      groups: ["zeug-admin@idm"],
    })
    expect(roleFromIdToken(token, "zeug-admin@idm", requestedAt)).toBeNull()
  })

  it.each([
    ["no token", undefined],
    ["not a token", "abc"],
    ["broken claims", "a.bm9wZQ.c"],
    ["no issue time", anIdToken({ groups: ["zeug-admin@idm"] })],
    ["groups not a list", anIdToken({ iat: 1e10, groups: "zeug-admin@idm" })],
  ])("refuses %s", (_, token) => {
    expect(roleFromIdToken(token, "zeug-admin@idm", requestedAt)).toBeNull()
  })
})

describe("idTokenIssuedAt", () => {
  it("reads when Kanidm issued the token", () => {
    expect(idTokenIssuedAt(anIdToken({ iat: seconds(NOW) }))).toEqual(NOW)
  })

  it("knows nothing about an unusable token", () => {
    expect(idTokenIssuedAt(null)).toBeNull()
    expect(idTokenIssuedAt(anIdToken({ groups: [] }))).toBeNull()
  })
})
