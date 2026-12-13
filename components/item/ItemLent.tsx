import { HandHelpingIcon } from "lucide-react"
import { type ItemLending, lentNotice } from "@/src/lib/lending"
import { ReportNotice } from "./ReportNotice"
import { ReturnItemButton } from "./ReturnItemButton"

/**
 * That the item is lent out and until when (LEND-001), right below its
 * name. Who has it is told only to them, with a button to give it back
 */
export function ItemLent({
  itemId,
  lending,
}: {
  itemId: number
  lending: ItemLending | null
}) {
  if (!lending) return null
  return (
    <ReportNotice
      label="Ausgeliehen"
      icon={<HandHelpingIcon />}
      action={
        lending.mine && (
          <ReturnItemButton itemId={itemId} className="h-11 w-full">
            Zurückgeben
          </ReturnItemButton>
        )
      }
    >
      {lentNotice(lending, new Date())}
    </ReportNotice>
  )
}
