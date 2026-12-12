import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { useRouter } from "@tanstack/react-router"
import { PackageCheckIcon, PackageXIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { setItemUsedUp } from "@/src/actions/itemActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { showError } from "@/src/lib/showError"

/**
 * Whether a consumable is used up (UX-017): everyone sees that it was
 * reported; logged-in users report it and take the report back once refilled
 */
export function ItemUsedUp({
  item,
  canEdit,
}: {
  item: Item
  canEdit: boolean
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const save = async (usedUp: boolean) => {
    setSaving(true)
    try {
      await setItemUsedUp({ data: { itemId: item.id, usedUp } })
      await router.invalidate()
      toast.success(
        usedUp
          ? "Danke, zum Nachbestellen gemeldet"
          : "Danke, als aufgefüllt vermerkt",
      )
    } catch (error) {
      showError(error, "Das konnte nicht gespeichert werden.")
    } finally {
      setSaving(false)
    }
  }

  if (!item.usedUpSince) {
    if (!canEdit || !item.consumable) return null
    return (
      <Button
        variant="outline"
        className="mt-2 w-full"
        disabled={saving}
        onClick={() => save(true)}
      >
        <PackageXIcon />
        Nachbestellen
      </Button>
    )
  }

  return (
    <section
      aria-label="Leer"
      className="mt-2 rounded-lg bg-warning-surface p-3"
    >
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
          onClick={() => save(false)}
        >
          <PackageCheckIcon />
          Wieder aufgefüllt
        </Button>
      )}
    </section>
  )
}
