import { describe, expect, it } from "vitest"
import { formatMoment } from "./formatMoment"

describe("formatMoment", () => {
  it.each([
    { utc: "2026-12-06T20:30:00Z", local: "06.12.2026, 21:30" },
    { utc: "2026-07-01T22:15:00Z", local: "02.07.2026, 00:15" },
  ])("$utc → $local (winter and summer time)", ({ utc, local }) => {
    expect(formatMoment(new Date(utc))).toBe(local)
  })
})
