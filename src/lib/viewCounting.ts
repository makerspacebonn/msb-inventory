import { createHash, randomBytes } from "node:crypto"
import { RateLimit } from "./rateLimit"

/** A person's views of one item count once per this window */
export const VIEW_WINDOW_MS = 60 * 60 * 1000

/**
 * Remembers which person saw which item recently, in memory only: nothing
 * about the viewer is stored. A restart forgets it, which at worst counts
 * one extra view
 */
export class RecentViews {
  private seen = new Map<string, number>()
  private lastCleanup = 0

  constructor(private readonly windowMs = VIEW_WINDOW_MS) {}

  /** Whether this view counts; the window starts with the counted view */
  shouldCount(viewer: string, itemId: number, now = Date.now()): boolean {
    this.cleanUp(now)
    const key = `${viewer}|${itemId}`
    const last = this.seen.get(key)
    if (last !== undefined && now - last < this.windowMs) return false
    this.seen.set(key, now)
    return true
  }

  get size() {
    return this.seen.size
  }

  // At most once per window, drop what has run out, so memory stays small
  private cleanUp(now: number) {
    if (now - this.lastCleanup < this.windowMs) return
    this.lastCleanup = now
    for (const [key, time] of this.seen) {
      if (now - time >= this.windowMs) this.seen.delete(key)
    }
  }
}

export type Visitor = {
  userId: string | null
  ip: string | undefined
  userAgent: string | null
}

/**
 * The visitor's address behind the reverse proxy. The proxy adds it at the
 * end of X-Forwarded-For; anything before it was sent by the visitor, who
 * could make up a new address for every request
 */
export function visitorAddress(forwardedFor: string | null) {
  return forwardedFor?.split(",").at(-1)?.trim() || undefined
}

// A new random salt for each server start; with the day mixed in, the same
// visitor gets a different key every day, and keys can't be traced back
const salt = randomBytes(16).toString("hex")

/**
 * Who is viewing: the user id when logged in, otherwise a hash of IP
 * address and browser. No cookie is needed, so there's nothing to consent
 * to, and the IP address itself is never kept
 */
export function viewerKey(viewer: Visitor & { day: string }): string {
  if (viewer.userId) return `user:${viewer.userId}`
  return `visitor:${hashed(viewer.day, viewer.ip, viewer.userAgent)}`
}

const hashed = (...parts: (string | null | undefined)[]) =>
  createHash("sha256")
    .update([salt, ...parts.map((part) => part ?? "")].join("|"))
    .digest("hex")

const HOUR = 60 * 60 * 1000

/**
 * Keeps scripts from inflating the statistics (SEC-005). More searches or
 * views still work, they just aren't counted
 */
export class CountingLimits {
  private searches = new RateLimit([{ count: 60, windowMs: HOUR }])
  // Visitors are told apart by their browser, too, and a script can claim to
  // be a new one each time. Higher, as everyone in the space shares an address
  private addresses = new RateLimit([{ count: 300, windowMs: HOUR }])

  allowsSearch(viewer: Visitor & { day: string }, now = Date.now()): boolean {
    return (
      this.searches.take(viewerKey(viewer), now) === 0 &&
      this.allowsAddress(viewer, now)
    )
  }

  /** For views, which already count only once per person, item and hour */
  allowsAddress(viewer: Visitor & { day: string }, now = Date.now()): boolean {
    if (viewer.userId) return true
    return this.addresses.take(hashed(viewer.day, viewer.ip), now) === 0
  }
}

// Words that crawlers, link previews and monitoring put in their user agent.
// Browsers driven by tests ("HeadlessChrome") are not crawlers
const CRAWLER =
  /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|curl|wget|python-requests|httpclient|monitor/i

/**
 * Whether a request comes from a crawler rather than a person's browser.
 * Searches and views of crawlers aren't counted
 */
export function isCrawler(userAgent: string | null | undefined): boolean {
  return !userAgent || CRAWLER.test(userAgent)
}
