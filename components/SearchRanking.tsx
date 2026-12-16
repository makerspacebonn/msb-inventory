import { useEffect, useId, useState } from "react"
import { fetchSearchRanking } from "@/src/actions/itemActions"
import type { SearchRanking as Ranking } from "@/src/repositories/ItemRepository"

// How a search ranks its results, on the dev server only (UX-061). The
// results are sorted by score = text rank × 2 + similarity; with synonyms,
// those with the searched words themselves first (UX-062)

const STORAGE_KEY = "msb-show-search-ranking"
const number = (value: number) => (value === 0 ? "–" : value.toFixed(3))

export function SearchRanking({ q }: { q: string }) {
  const toggleId = useId()
  const [shown, setShown] = useState(false)
  const [rows, setRows] = useState<Ranking[] | null>(null)

  useEffect(() => {
    setShown(localStorage.getItem(STORAGE_KEY) === "1")
  }, [])

  useEffect(() => {
    if (!shown) return
    let current = true
    setRows(null)
    fetchSearchRanking({ data: q }).then((result) => {
      if (current) setRows(result)
    })
    return () => {
      current = false
    }
  }, [shown, q])

  const toggle = (on: boolean) => {
    localStorage.setItem(STORAGE_KEY, on ? "1" : "0")
    setShown(on)
  }

  return (
    <section className="mt-8 grid gap-2 rounded-xl border border-dashed p-4 text-sm">
      <div className="flex items-center gap-2">
        <input
          id={toggleId}
          type="checkbox"
          checked={shown}
          onChange={(e) => toggle(e.target.checked)}
          className="size-4"
        />
        <label htmlFor={toggleId} className="font-medium">
          Gewichtung zeigen (nur Entwicklung)
        </label>
      </div>
      {shown && (
        <>
          <p className="text-muted-foreground">
            Sortiert nach Punkten = Textrang × 2 + Ähnlichkeit; mit Synonymen
            zuerst die Items mit den gesuchten Wörtern selbst, dann nach
            Namensstufe: 2 ein Wort im Namen beginnt mit dem Suchtext, 1 der
            Name hat ihn mitten im Wort, 0 nicht. Der Textrang zählt Treffer im
            Namen (A) am meisten, dann in Schlagworten (B), Kategorie,
            Hersteller und Modell (C), zuletzt in Beschreibung und Notizen (D);
            die Anteile sind einzeln berechnet und ergeben zusammen nicht genau
            den Textrang. Ähnlichkeit: wie ähnlich der ganze Text dem Suchtext
            ist (Trigramme).
          </p>
          {rows === null ? (
            <p>Lädt…</p>
          ) : rows.length === 0 ? (
            <p>Nichts zu gewichten: die Suche hat keinen Suchtext.</p>
          ) : (
            <RankingTable rows={rows} />
          )}
        </>
      )}
    </section>
  )
}

/** Columns after the item: label and value, in the order of the table */
const COLUMNS: { label: string; value: (row: Ranking) => number }[] = [
  { label: "Namensstufe", value: (row) => row.nameMatch },
  { label: "Name A", value: (row) => row.nameShare },
  { label: "Tags B", value: (row) => row.tagShare },
  { label: "Kat./Herst. C", value: (row) => row.detailShare },
  { label: "Text D", value: (row) => row.textShare },
  { label: "Textrang", value: (row) => row.textRank },
  { label: "Ähnlichk.", value: (row) => row.similarity },
  { label: "Punkte", value: (row) => row.score },
]

function RankingTable({ rows }: { rows: Ranking[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full tabular-nums">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="pr-3">#</th>
            <th className="pr-3">Item</th>
            {COLUMNS.map(({ label }) => (
              <th key={label} className="pr-3 text-right">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id} className="border-t">
              <td className="pr-3">{index + 1}</td>
              <td className="pr-3">
                {row.name}
                {row.fullText && !row.ownWords && (
                  <span className="text-muted-foreground"> (nur Synonym)</span>
                )}
                {!row.fullText && (
                  <span className="text-muted-foreground">
                    {" "}
                    (nur Textähnlichkeit)
                  </span>
                )}
              </td>
              {COLUMNS.map(({ label, value }) => (
                <td key={label} className="pr-3 text-right">
                  {number(value(row))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
