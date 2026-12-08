import { describe, expect, it } from "vitest"
import { msUntilSessionCheck } from "./sessionCheck"

const now = new Date("2026-12-08T12:00:00Z")
const inSeconds = (s: number) => new Date(now.getTime() + s * 1000)

describe("msUntilSessionCheck", () => {
  it("waits until just after the session expires", () => {
    expect(msUntilSessionCheck(inSeconds(600), now)).toBe(601_000)
  })

  it("doesn't ask all the time when the clock is ahead", () => {
    expect(msUntilSessionCheck(inSeconds(-600), now)).toBe(30_000)
  })

  it("stays within what a timer can wait", () => {
    expect(msUntilSessionCheck(inSeconds(30 * 24 * 3600), now)).toBe(
      24 * 3600 * 1000,
    )
  })
})
