import type { Item } from "@server/app/types"
import { PackageXIcon } from "lucide-react"
import { formatMoment } from "@/src/lib/formatMoment"
import { ReportNotice } from "./ReportNotice"

/**
 * That a consumable was reported used up (UX-017), right below its name;
 * the action bar marks it refilled (UX-047)
 */
export function ItemUsedUp({
  item,
  canEdit,
}: {
  item: Item
  canEdit: boolean
}) {
  if (!item.usedUpSince) return null
  return (
    <ReportNotice label="Leer" icon={<PackageXIcon />}>
      Zum Nachbestellen gemeldet am {formatMoment(item.usedUpSince)} Uhr.
      {canEdit && " Wer Nachschub einräumt, tippt auf „Wieder aufgefüllt“."}
    </ReportNotice>
  )
}
