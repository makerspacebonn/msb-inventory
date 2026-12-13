import { LendingActionButton } from "@components/lending/LendingActionButton"
import { XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cancelLending } from "@/src/actions/lendingActions"

/** Calls off an announced lending before it starts (LEND-004) */
export function CancelLendingButton({
  lendingId,
  ...button
}: {
  lendingId: number
  className?: string
  /** For screen readers, when the text alone doesn't say which lending */
  label?: string
  children: ReactNode
}) {
  return (
    <LendingActionButton
      run={() => cancelLending({ data: { lendingId } })}
      done="Abgesagt"
      icon={<XIcon />}
      {...button}
    />
  )
}
