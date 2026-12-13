import { LendingActionButton } from "@components/lending/LendingActionButton"
import { Undo2Icon } from "lucide-react"
import type { ReactNode } from "react"
import { returnItem } from "@/src/actions/lendingActions"

/** Ends the user's lending of an item (LEND-001) */
export function ReturnItemButton({
  itemId,
  ...button
}: {
  itemId: number
  className?: string
  /** For screen readers, when the text alone doesn't say which item */
  label?: string
  children: ReactNode
}) {
  return (
    <LendingActionButton
      run={() => returnItem({ data: { itemId } })}
      done="Danke, zurückgegeben"
      icon={<Undo2Icon />}
      {...button}
    />
  )
}
