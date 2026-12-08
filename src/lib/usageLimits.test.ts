import { describe, expect, it } from "vitest"
import { formatWait, takeAiRequest } from "./usageLimits"

const start = Date.parse("2026-12-08T12:00:00Z")
const MINUTE = 60_000

describe("formatWait", () => {
  it.each([
    [1, "in einer Minute"],
    [MINUTE + 1, "in 2 Minuten"],
    [59 * MINUTE, "in 59 Minuten"],
    [60 * MINUTE, "in einer Stunde"],
    [61 * MINUTE, "in 2 Stunden"],
  ])("%i ms: %s", (ms, text) => expect(formatWait(ms)).toBe(text))
})

describe("takeAiRequest", () => {
  it("leaves the busiest hour so far alone, and stops a script", () => {
    // One every two minutes, all day, is more than anyone ever did
    for (let i = 0; i < 100; i++) takeAiRequest("busy", start + i * 2 * MINUTE)

    for (let i = 0; i < 60; i++) takeAiRequest("script", start)
    expect(() => takeAiRequest("script", start + 10 * MINUTE)).toThrow(
      expect.objectContaining({
        code: "AI_RATE_LIMITED",
        message:
          "Du hast die KI sehr oft genutzt und dein Limit erreicht. Bitte versuche es in 50 Minuten erneut.",
      }),
    )
    expect(() => takeAiRequest("someone else", start)).not.toThrow()
  })
})
