import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { CheckIcon, MapPinIcon, SearchXIcon } from "lucide-react"
import { setItemMissing } from "@/src/actions/itemActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { useSaveAndReload } from "../useSaveAndReload"

/**
 * That the item was reported missing (UX-016): everyone sees it, logged-in
 * users take the report back. Reporting is in the item's action bar (UX-044)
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

  if (!item.missingSince) return null

  return (
    <section
      aria-label="Vermisst"
      className="rounded-lg bg-warning-surface p-3"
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
