import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { Link, useRouter } from "@tanstack/react-router"
import { CheckIcon, MapPinIcon, SearchXIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { setItemMissing } from "@/src/actions/itemActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { showError } from "@/src/lib/showError"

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
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const save = async (missing: boolean) => {
    setSaving(true)
    try {
      await setItemMissing({ data: { itemId: item.id, missing } })
      await router.invalidate()
      toast.success(
        missing ? "Danke, als vermisst gemeldet" : "Danke, Meldung entfernt",
      )
    } catch (error) {
      showError(error, "Das konnte nicht gespeichert werden.")
    } finally {
      setSaving(false)
    }
  }

  if (!item.missingSince) {
    // Without a location there is no place where it could be missing
    if (!canEdit || !item.locationId) return null
    return (
      <Button
        variant="outline"
        className="mt-2 w-full"
        disabled={saving}
        onClick={() => save(true)}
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
            onClick={() => save(false)}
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
