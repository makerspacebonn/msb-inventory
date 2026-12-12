import type { Item } from "@server/app/types"
import { SearchXIcon } from "lucide-react"
import { formatMoment } from "@/src/lib/formatMoment"
import { ReportNotice } from "./ReportNotice"

/**
 * That the item was reported missing (UX-016), right below its name; the
 * action bar resolves it (UX-047)
 */
export function ItemMissing({ item }: { item: Item }) {
  if (!item.missingSince) return null
  return (
    <ReportNotice label="Vermisst" icon={<SearchXIcon />}>
      Nicht am angegebenen Ort gefunden, gemeldet am{" "}
      {formatMoment(item.missingSince)} Uhr.
    </ReportNotice>
  )
}
