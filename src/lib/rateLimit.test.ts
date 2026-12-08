import { describe, expect, it } from "vitest"
import { RateLimit } from "./rateLimit"

const start = Date.parse("2026-12-08T12:00:00Z")

describe("RateLimit", () => {
  it("allows the count, then says how long to wait", () => {
    const limit = new RateLimit([{ count: 2, windowMs: 1000 }])
    expect(limit.take("a", start)).toBe(0)
    expect(limit.take("a", start + 400)).toBe(0)
    expect(limit.take("a", start + 500)).toBe(500)
    // The first use has left the window, the second hasn't
    expect(limit.take("a", start + 1000)).toBe(0)
    expect(limit.take("a", start + 1001)).toBe(399)
  })

  it("doesn't count refused uses, so trying again doesn't prolong the wait", () => {
    const limit = new RateLimit([{ count: 1, windowMs: 1000 }])
    limit.take("a", start)
    for (let i = 1; i < 10; i++) limit.take("a", start + i * 100)
    expect(limit.take("a", start + 1000)).toBe(0)
  })

  it("keeps people apart", () => {
    const limit = new RateLimit([{ count: 1, windowMs: 1000 }])
    expect(limit.take("a", start)).toBe(0)
    expect(limit.take("b", start)).toBe(0)
  })

  it("applies all windows and reports the longest wait", () => {
    const limit = new RateLimit([
      { count: 2, windowMs: 1000 },
      { count: 3, windowMs: 10_000 },
    ])
    expect(limit.take("a", start)).toBe(0)
    expect(limit.take("a", start + 1000)).toBe(0)
    expect(limit.take("a", start + 2000)).toBe(0)
    expect(limit.take("a", start + 4000)).toBe(6000)
  })

  it("never allows more than the count in any window", () => {
    const limit = new RateLimit([{ count: 5, windowMs: 1000 }])
    const allowed: number[] = []
    for (let i = 0; i < 500; i++) {
      const now = start + i * 37
      if (limit.take("a", now) === 0) allowed.push(now)
    }
    for (const from of allowed) {
      const within = allowed.filter((t) => t >= from && t < from + 1000)
      expect(within.length).toBeLessThanOrEqual(5)
    }
  })

  it("forgets people after the longest window", () => {
    const limit = new RateLimit([{ count: 1, windowMs: 1000 }])
    for (let i = 0; i < 50; i++) limit.take(`visitor ${i}`, start)
    limit.take("later", start + 2000)
    expect(limit.size).toBe(1)
  })
})
