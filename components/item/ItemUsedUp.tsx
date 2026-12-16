import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { PackageXIcon, PencilIcon } from "lucide-react"
import { useState } from "react"
import { formatMoment } from "@/src/lib/formatMoment"
import { ReorderDialog } from "./ReorderDialog"
import { ReportNotice } from "./ReportNotice"

/**
 * That a consumable was reported used up (UX-017), right below its name,
 * with what to reorder (STOCK-003); the action bar marks it refilled (UX-047)
 */
export function ItemUsedUp({
  item,
  canEdit,
}: {
  item: Item
  canEdit: boolean
}) {
  const [editing, setEditing] = useState(false)
  if (!item.usedUpSince) return null
  return (
    <ReportNotice
      label="Leer"
      icon={<PackageXIcon />}
      note={item.reorderNote}
      action={
        canEdit && (
          <>
            <Button
              variant="outline"
              className="h-11"
              onClick={() => setEditing(true)}
            >
              <PencilIcon />
              {item.reorderNote ? "Notiz ändern" : "Notiz ergänzen"}
            </Button>
            <ReorderDialog
              item={item}
              open={editing}
              onOpenChange={setEditing}
            />
          </>
        )
      }
    >
      Zum Nachbestellen gemeldet am {formatMoment(item.usedUpSince)} Uhr.
      {canEdit && " Wer Nachschub einräumt, tippt auf „Wieder aufgefüllt“."}
    </ReportNotice>
  )
}
