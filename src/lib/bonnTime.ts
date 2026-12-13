/**
 * The space is in Bonn: days, lending times and statistics count in its
 * time zone, the same on the server and in the browser (ARCH-015)
 */
export const BONN_TIME_ZONE = "Europe/Berlin"

const dayFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: BONN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** The calendar day in Bonn at a moment, "2026-12-14" */
export function bonnDay(moment: Date): string {
  // Swedish formats dates as YYYY-MM-DD
  return dayFormat.format(moment)
}
