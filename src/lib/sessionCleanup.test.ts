import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { log } from "./log"
import { scheduleSessionCleanup } from "./sessionCleanup"

// Which sessions are removed is tested with a real database, in
// e2e/tests/session-cleanup.spec.ts

const HOUR = 60 * 60 * 1000

describe("scheduleSessionCleanup", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-08T12:00:00Z") })
    vi.spyOn(log, "info").mockImplementation(() => {})
    vi.spyOn(log, "error").mockImplementation(() => {})
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("runs at the start and then once a day, until stopped", async () => {
    const runs: string[] = []
    const stop = scheduleSessionCleanup(async (now) => {
      runs.push(now.toISOString())
      return 0
    })
    await vi.advanceTimersByTimeAsync(49 * HOUR)
    expect(runs).toEqual([
      "2026-12-08T12:00:00.000Z",
      "2026-12-09T12:00:00.000Z",
      "2026-12-10T12:00:00.000Z",
    ])

    stop()
    await vi.advanceTimersByTimeAsync(48 * HOUR)
    expect(runs).toHaveLength(3)
  })

  it("goes on after a failure, e.g. when the database is away", async () => {
    let runs = 0
    const stop = scheduleSessionCleanup(async () => {
      runs++
      if (runs === 1) throw new Error("no connection")
      return 2
    })
    await vi.advanceTimersByTimeAsync(25 * HOUR)
    stop()
    expect(runs).toBe(2)
    expect(log.error).toHaveBeenCalledOnce()
    expect(log.info).toHaveBeenCalledWith("Removed expired sessions", {
      count: 2,
    })
  })
})
