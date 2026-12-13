import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { HandHelpingIcon, Undo2Icon } from "lucide-react"
import { returnItem } from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { type ItemLending, isOverdue } from "@/src/lib/lending"
import { ReportNotice } from "./ReportNotice"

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
  const { saving, save } = useSaveAndReload()
  if (!lending) return null
  const until = `${formatMoment(lending.dueAt)} Uhr`
  const overdue = isOverdue(lending, new Date())
  const text = lending.mine
    ? overdue
      ? `Du hast es ausgeliehen. Es sollte seit ${until} zurück sein.`
      : `Du hast es ausgeliehen, bis ${until}.`
    : overdue
      ? `Es sollte seit ${until} zurück sein.`
      : `Bis ${until}.`
  return (
    <ReportNotice
      label="Ausgeliehen"
      icon={<HandHelpingIcon />}
      action={
        lending.mine && (
          <Button
            variant="outline"
            className="h-11 w-full"
            disabled={saving}
            onClick={() =>
              save(
                () => returnItem({ data: { itemId } }),
                "Danke, zurückgegeben",
              )
            }
          >
            <Undo2Icon />
            Zurückgeben
          </Button>
        )
      }
    >
      {text}
    </ReportNotice>
  )
}
