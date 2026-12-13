import { LendingActionButton } from "@components/lending/LendingActionButton"
import { HandHelpingIcon, Undo2Icon } from "lucide-react"
import { endLending } from "@/src/actions/lendingActions"
import {
  type Borrower,
  contactHref,
  type ItemLending,
  lentNotice,
} from "@/src/lib/lending"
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
        lending.mine ? (
          <ReturnItemButton itemId={itemId} className="h-11 w-full">
            Zurückgeben
          </ReturnItemButton>
        ) : (
          // Lending admins take it back, e.g. from an external party
          lending.borrower && (
            <LendingActionButton
              run={() => endLending({ data: { lendingId: lending.id } })}
              done="Zurückgenommen"
              icon={<Undo2Icon />}
              className="h-11 w-full"
            >
              Zurückgenommen
            </LendingActionButton>
          )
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

/**
 * Who has it, with a way to reach them; for lending admins (LEND-003). An
 * external party (LEND-005) is marked as such
 */
export function BorrowerLine({ borrower }: { borrower: Borrower }) {
  const [name, reach] =
    borrower.kind === "external"
      ? [`${borrower.name} (extern)`, borrower.contact]
      : [borrower.name || "einem Konto ohne Namen", borrower.email]
  const href =
    reach &&
    (borrower.kind === "external" ? contactHref(reach) : `mailto:${reach}`)
  return (
    <span className="block wrap-anywhere">
      Bei {name}
      {reach && (
        <>
          {" · "}
          {href ? (
            <a href={href} className="underline">
              {reach}
            </a>
          ) : (
            reach
          )}
        </>
      )}
    </span>
  )
}
