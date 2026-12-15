import { Button } from "@components/ui/button"
import { Link } from "@tanstack/react-router"
import { SearchXIcon } from "lucide-react"
import { parseSearchQuery } from "@/src/lib/searchQuery"
import { resultsAnnouncement } from "@/src/lib/searchResultsText"
import { activeFilters, type CountedWayOut } from "@/src/lib/searchWayOuts"

/**
 * A search without results (UX-072): names the filters that cause it and
 * offers the ways out that find something, with how many each finds
 */
export function NothingFound({
  q,
  ways,
}: {
  q: string
  ways: CountedWayOut[]
}) {
  const filters = activeFilters(q)
  const { text } = parseSearchQuery(q)
  const found = ways.filter(({ count }) => count > 0)
  return (
    <section
      aria-labelledby="nothing-found"
      className="grid justify-items-start gap-3 rounded-lg border bg-card px-4 py-6"
    >
      <span className="grid size-12 place-items-center rounded-lg bg-brand-surface text-brand-text">
        <SearchXIcon className="size-6" aria-hidden="true" />
      </span>
      <h2 id="nothing-found" className="text-lg font-bold wrap-anywhere">
        {filters.length > 0
          ? "Mit diesen Filtern gibt es nichts."
          : `Nichts gefunden für „${text}“.`}
      </h2>
      <p className="text-muted-foreground wrap-anywhere">
        {filters.length > 0
          ? `Gefiltert nach: ${filters.map(({ label }) => label).join(", ")}.`
          : "Versuch ein anderes Wort, einen Teil des Namens oder die ID vom Etikett."}
      </p>
      {found.length > 0 && (
        <ul aria-label="So findest du etwas" className="grid gap-2">
          {found.map((way) => (
            <li key={way.query}>
              <Button variant="secondary" className="h-11" asChild>
                <Link to="/items" search={{ q: way.query }}>
                  {way.label}: {resultsAnnouncement(way.count)}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/items"
        className="inline-flex min-h-11 items-center text-brand-text underline underline-offset-2"
      >
        Alle Items anzeigen
      </Link>
    </section>
  )
}
