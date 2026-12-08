export type Limit = { count: number; windowMs: number }

/**
 * Limits how often something happens per key (e.g. a person), over one or
 * more sliding windows. In memory only: the app is a single process, and a
 * restart merely starts counting anew
 */
export class RateLimit {
  private taken = new Map<string, number[]>()
  private lastCleanup = 0
  private readonly longest: number

  constructor(private readonly limits: readonly Limit[]) {
    this.longest = Math.max(...limits.map((limit) => limit.windowMs))
  }

  /**
   * Takes one use. Returns 0 if it's within the limits, otherwise how many
   * milliseconds until the next one is; a refused use doesn't count
   */
  take(key: string, now = Date.now()): number {
    this.cleanUp(now)
    const times = (this.taken.get(key) ?? []).filter(
      (time) => now - time < this.longest,
    )
    const wait = Math.max(
      0,
      ...this.limits.map(({ count, windowMs }) => {
        // The use that has to leave the window before another one fits
        const blocking = times.at(-count)
        return blocking === undefined ? 0 : blocking + windowMs - now
      }),
    )
    if (wait === 0) times.push(now)
    this.taken.set(key, times)
    return wait
  }

  get size() {
    return this.taken.size
  }

  // At most once per window, drop what has run out, so memory stays small
  private cleanUp(now: number) {
    if (now - this.lastCleanup < this.longest) return
    this.lastCleanup = now
    for (const [key, times] of this.taken) {
      if (now - (times.at(-1) ?? 0) >= this.longest) this.taken.delete(key)
    }
  }
}
