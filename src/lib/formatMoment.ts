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
