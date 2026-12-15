import { TEXT_SEARCH_LIMIT } from "./listLimits"

/**
 * The link from the instant results to the results page (UX-071), with
 * the number of results once known; a full text search stops at a limit
 */
export function allResultsText(count: number | null): string {
  if (count === null || count === 0) return "Alle Ergebnisse anzeigen"
  if (count === 1) return "1 Ergebnis anzeigen"
  if (count >= TEXT_SEARCH_LIMIT) {
    return `Alle ${TEXT_SEARCH_LIMIT}+ Ergebnisse anzeigen`
  }
  return `Alle ${count} Ergebnisse anzeigen`
}

/** What a screen reader hears when results arrive */
export function resultsAnnouncement(count: number): string {
  if (count === 0) return "Keine Ergebnisse"
  if (count === 1) return "1 Ergebnis"
  if (count >= TEXT_SEARCH_LIMIT)
    return `Mehr als ${TEXT_SEARCH_LIMIT - 1} Ergebnisse`
  return `${count} Ergebnisse`
}

/**
 * Where a result is, from the top: "Werkstatt › Regal 3 › Box 67"; null
 * without a location or where visitors may not see it
 */
export function placeText(
  locationName: string | null | undefined,
  locationPath: string[] | null | undefined,
): string | null {
  if (!locationName) return null
  return [...(locationPath ?? []), locationName].join(" › ")
}
