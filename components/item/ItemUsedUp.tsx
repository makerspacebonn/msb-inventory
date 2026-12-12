import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { PackageCheckIcon, PackageXIcon } from "lucide-react"
import { setItemUsedUp } from "@/src/actions/itemActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { useSaveAndReload } from "../useSaveAndReload"

/**
 * That a consumable was reported used up (UX-017): everyone sees it,
 * logged-in users take it back once refilled. Reporting is in the item's
 * action bar (UX-044)
 */
export function ItemUsedUp({
  item,
  canEdit,
}: {
  item: Item
  canEdit: boolean
}) {
  const { saving, save } = useSaveAndReload()
  const mark = (usedUp: boolean) =>
    save(
      () => setItemUsedUp({ data: { itemId: item.id, usedUp } }),
      usedUp
        ? "Danke, zum Nachbestellen gemeldet"
        : "Danke, als aufgefüllt vermerkt",
    )

  if (!item.usedUpSince) return null

  return (
    <section aria-label="Leer" className="rounded-lg bg-warning-surface p-3">
      <p className="flex items-center gap-2 font-semibold text-warning">
        <PackageXIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        Leer
      </p>
      <p className="mt-1 text-sm">
        Als aufgebraucht gemeldet am {formatMoment(item.usedUpSince)} Uhr.
      </p>
      {canEdit && (
        <Button
          variant="outline"
          className="mt-3 w-full"
          disabled={saving}
          onClick={() => mark(false)}
        >
          <PackageCheckIcon />
          Wieder aufgefüllt
        </Button>
      )}
    </section>
  )
}
