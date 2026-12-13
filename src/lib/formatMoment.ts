import { BONN_TIME_ZONE } from "./bonnTime"

/** "06.12.2026, 21:30" in Bonn, the same on the server and in the browser */
export function formatMoment(moment: Date): string {
  return moment.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: BONN_TIME_ZONE,
  })
}

/** "05.11." for a calendar day "2026-11-05" */
export function formatShortDay(day: string): string {
  const [, month, date] = day.split("-")
  return `${date}.${month}.`
}

/** "Do., 05.11.2026" for a calendar day "2026-11-05" */
export function formatLongDay(day: string): string {
  // Noon UTC is that same day in every time zone
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  })
}
