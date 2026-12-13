import { formatMoment } from "../../src/lib/formatMoment"

/** The browser runs far from Bonn, so a time shown in its zone is caught */
export const FAR_AWAY = { timezoneId: "Asia/Tokyo" }

/**
 * Matches any Bonn time ("06.12.2026, 21:30") of the last `minutes` minutes,
 * for times the page shows of things that happened just now
 */
export function recentBonnTime(minutes: number): RegExp {
  const now = Date.now()
  const times = Array.from({ length: minutes + 2 }, (_, i) =>
    formatMoment(new Date(now - (i - 1) * 60_000)),
  )
  return new RegExp(times.map((t) => t.replace(/\./g, "\\.")).join("|"))
}
