import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { CheckIcon, MapPinIcon, SearchXIcon } from "lucide-react"
import { setItemMissing } from "@/src/actions/itemActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { useSaveAndReload } from "../useSaveAndReload"

/**
 * Whether the item is where the inventory says (UX-016): everyone sees that
 * it was reported missing; logged-in users report it and take the report back
 */
export function ItemMissing({
  item,
  canEdit,
}: {
  item: Item
  canEdit: boolean
}) {
  const { saving, save } = useSaveAndReload()
  const mark = (missing: boolean) =>
    save(
      () => setItemMissing({ data: { itemId: item.id, missing } }),
      missing ? "Danke, als vermisst gemeldet" : "Danke, Meldung entfernt",
    )

  if (!item.missingSince) {
    // Without a location there is no place where it could be missing
    if (!canEdit || !item.locationId) return null
    return (
      <Button
        variant="outline"
        className="mt-2 w-full"
        disabled={saving}
        onClick={() => mark(true)}
      >
        <SearchXIcon />
        Nicht da
      </Button>
    )
  }

  return (
    <section
      aria-label="Vermisst"
      className="mt-2 rounded-lg bg-warning-surface p-3"
    >
      <p className="flex items-center gap-2 font-semibold text-warning">
        <SearchXIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        Vermisst
      </p>
      <p className="mt-1 text-sm">
        Nicht am angegebenen Ort gefunden, gemeldet am{" "}
        {formatMoment(item.missingSince)} Uhr.
      </p>
      {canEdit && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => mark(false)}
          >
            <CheckIcon />
            Wieder da
          </Button>
          <Button variant="outline" asChild>
            <Link
              to="/items/$itemId/location/add"
              params={{ itemId: item.id.toString() }}
            >
              <MapPinIcon />
              Woanders
            </Link>
          </Button>
        </div>
      )}
    </section>
  )
}
