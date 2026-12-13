import { HandHelpingIcon } from "lucide-react"
import { type Borrower, type ItemLending, lentNotice } from "@/src/lib/lending"
import { ReportNotice } from "./ReportNotice"
import { ReturnItemButton } from "./ReturnItemButton"

/**
 * That the item is lent out and until when (LEND-001), right below its
 * name. Who has it is told only to them, with a button to give it back,
 * and to lending admins (LEND-003)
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
      {lending.borrower && !lending.mine && (
        <BorrowerLine borrower={lending.borrower} />
      )}
    </ReportNotice>
  )
}

/** Who has it, with a way to reach them; for lending admins (LEND-003) */
export function BorrowerLine({ borrower }: { borrower: Borrower }) {
  return (
    <span className="block wrap-anywhere">
      Bei {borrower.name || "einem Konto ohne Namen"}
      {borrower.email && (
        <>
          {" · "}
          <a href={`mailto:${borrower.email}`} className="underline">
            {borrower.email}
          </a>
        </>
      )}
    </span>
  )
}
