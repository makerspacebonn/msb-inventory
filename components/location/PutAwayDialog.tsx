import { QrScanner } from "@components/lending/QrScanner"
import { SearchStatus } from "@components/SearchStatus"
import { Thumb } from "@components/Thumb"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import type { Item, Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { MapPinIcon, PlusIcon, SearchIcon, Undo2Icon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"
import {
  fetchItem,
  putItemAway,
  searchAllItems,
  setItemLocation,
  undoPutAway,
} from "@/src/actions/itemActions"
import { useSearch } from "@/src/hooks/useSearch"
import { itemIdOf } from "@/src/lib/scanReturn"
import { showError } from "@/src/lib/showError"
import { useSaveAndReload } from "../useSaveAndReload"
import { type ExistingMarker, MarkerStep } from "./LocationMarkers"

type PutAway = Pick<Item, "id" | "name" | "imagePath"> & {
  state: "here" | "undone" | "marked"
}

/**
 * Puts items into the place one is at (UX-079): scan their labels or search
 * them. Stays open for the next one; each can be taken back or marked on
 * the place's photo. The page shows the new contents once closed
 */
export function PutAwayDialog({
  location,
  markers,
  open,
  onOpenChange,
}: {
  location: Location
  markers: ExistingMarker[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  // Each change shows on the page behind at once
  const { saving, save } = useSaveAndReload()
  const [typed, setTyped] = useState("")
  const search = useSearch(typed, (query) => searchAllItems({ data: query }))
  const [focused, setFocused] = useState(false)
  // Kept while a result is tapped, which takes the focus first
  const searching = focused || typed.trim() !== ""
  const [done, setDone] = useState<PutAway[]>([])
  const [marking, setMarking] = useState<PutAway | null>(null)
  // The camera sees a label many times; each counts once
  const scanned = useRef(new Set<number>())

  const close = (next: boolean) => {
    onOpenChange(next)
    if (next) return
    setTyped("")
    setDone([])
    setMarking(null)
    scanned.current.clear()
  }

  const update = (id: number, state: PutAway["state"]) =>
    setDone((all) =>
      all.map((each) => (each.id === id ? { ...each, state } : each)),
    )

  const putAway = async (item: Item) => {
    if (item.locationId === location.id) {
      toast.info(`„${item.name}“ liegt schon hier`)
      return
    }
    const { id, name, imagePath } = item
    const saved = await save(
      () => putItemAway({ data: { itemId: id, locationId: location.id } }),
      `„${name}“ eingeräumt`,
      "Das Item konnte nicht eingeräumt werden.",
    )
    if (!saved) return
    setDone((all) => [
      { id, name, imagePath, state: "here" },
      ...all.filter((each) => each.id !== id),
    ])
    setTyped("")
  }

  const onScan = async (text: string) => {
    const itemId = itemIdOf(text)
    if (itemId === null || scanned.current.has(itemId)) return
    scanned.current.add(itemId)
    try {
      const item = await fetchItem({ data: itemId })
      if (item) await putAway(item)
      else toast.error("Dieses Item gibt es nicht (mehr)")
    } catch (error) {
      showError(error, "Das Item konnte nicht geladen werden.")
    }
  }

  const undo = async ({ id, name }: PutAway) => {
    const saved = await save(
      () => undoPutAway({ data: { itemId: id, locationId: location.id } }),
      `„${name}“ liegt wieder wie vorher`,
      "Das ließ sich nicht rückgängig machen.",
    )
    if (!saved) return
    scanned.current.delete(id)
    update(id, "undone")
  }

  const saveMarker = async (item: PutAway, x: number, y: number) => {
    const saved = await save(
      () =>
        setItemLocation({
          data: {
            itemId: item.id,
            locationId: location.id,
            parentLocationMarker: { id: 1, x, y },
          },
        }),
      "Markierung gespeichert",
      "Die Markierung konnte nicht gespeichert werden.",
    )
    if (!saved) return
    update(item.id, "marked")
    setMarking(null)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        // Scanning comes first; the keyboard opens only when one searches
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="top-0 left-0 h-dvh max-h-dvh max-w-none translate-x-0 translate-y-0 content-start overflow-y-auto rounded-none border-0 md:top-1/2 md:left-1/2 md:h-auto md:max-h-[90dvh] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border"
      >
        {marking && hasImage(location) ? (
          <MarkerStep
            location={location}
            markers={markers}
            description={`Tippe auf das Foto, wo „${marking.name}“ in „${location.name}“ liegt.`}
            onConfirm={(marker) =>
              marker
                ? saveMarker(marking, marker.x, marker.y)
                : setMarking(null)
            }
            onCancel={() => setMarking(null)}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Einräumen in „{location.name}“</DialogTitle>
              <DialogDescription>
                Scanne das Etikett eines Items oder such es.
              </DialogDescription>
            </DialogHeader>

            {/* While searching the field moves up to the top */}
            {!searching && (
              <QrScanner
                onScan={onScan}
                // Small: searching below it should stay in view
                frameClassName="mx-auto w-48"
                missingHint="Hier gibt es keine Kamera. Such das Item unten."
              />
            )}

            <div className="relative">
              <SearchIcon
                className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder="Item suchen …"
                aria-label="Item suchen"
                className="pl-9"
              />
            </div>
            {typed.trim() && (
              <Results
                search={search}
                here={location.id}
                disabled={saving}
                onChoose={putAway}
              />
            )}

            {done.length > 0 && (
              <section aria-labelledby="put-away" className="grid gap-2">
                <h3 id="put-away" className="font-semibold">
                  Eingeräumt
                </h3>
                <ul className="grid gap-2">
                  {done.map((item) => (
                    <DoneRow
                      key={item.id}
                      item={item}
                      canMark={hasImage(location)}
                      onUndo={() => undo(item)}
                      onMark={() => setMarking(item)}
                    />
                  ))}
                </ul>
              </section>
            )}

            <div className="grid gap-2 pt-2">
              <Button asChild variant="outline" className="h-11">
                <Link to="/items/add" search={{ in: location.id }}>
                  <PlusIcon />
                  Neues Item hier anlegen
                </Link>
              </Button>
              <Button className="h-11" onClick={() => close(false)}>
                Fertig
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Search results to put away, each saying where it is now */
function Results({
  search,
  here,
  disabled,
  onChoose,
}: {
  search: ReturnType<typeof useSearch<Item[]>>
  here: number
  /** While the last one is saved */
  disabled: boolean
  onChoose: (item: Item) => void
}) {
  if (search.kind !== "found") return <SearchStatus search={search} />
  if (search.results.length === 0) {
    return <p className="text-muted-foreground">Kein Item gefunden.</p>
  }
  return (
    <ul aria-label="Gefundene Items" className="grid gap-2">
      {search.results.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-lg border p-2 text-left hover:bg-muted disabled:opacity-60"
            disabled={disabled}
            onClick={() => onChoose(item)}
          >
            <Thumb folder="items" imagePath={item.imagePath} size="md" />
            <span className="grid min-w-0">
              <span className="font-medium wrap-anywhere">{item.name}</span>
              <span className="text-sm text-muted-foreground">
                {whereNow(item, here)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** "liegt schon hier", "liegt in Box 7", "ohne Ort" */
function whereNow(item: Item, here: number): string {
  if (item.locationId === here) return "liegt schon hier"
  return item.locationName ? `liegt in ${item.locationName}` : "ohne Ort"
}

/** One item put away, to take back or mark on the photo */
function DoneRow({
  item,
  canMark,
  onUndo,
  onMark,
}: {
  item: PutAway
  canMark: boolean
  onUndo: () => void
  onMark: () => void
}) {
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
      <Thumb folder="items" imagePath={item.imagePath} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium wrap-anywhere">{item.name}</span>
        <span className="text-sm text-muted-foreground">
          {item.state === "undone"
            ? "Rückgängig gemacht"
            : item.state === "marked"
              ? "Eingeräumt und markiert"
              : "Eingeräumt"}
        </span>
      </span>
      {/* Marked, its last change isn't putting it away any more */}
      {item.state === "here" && (
        <span className="flex gap-2">
          {canMark && (
            <Button variant="outline" className="h-11" onClick={onMark}>
              <MapPinIcon />
              Markieren
            </Button>
          )}
          <Button
            variant="outline"
            className="h-11"
            aria-label={`Rückgängig: ${item.name}`}
            onClick={onUndo}
          >
            <Undo2Icon />
            Rückgängig
          </Button>
        </span>
      )}
    </li>
  )
}
