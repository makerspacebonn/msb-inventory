import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { Undo2Icon } from "lucide-react"
import type { ReactNode } from "react"
import { returnItem } from "@/src/actions/lendingActions"

/** Ends the user's lending of an item (LEND-001) */
export function ReturnItemButton({
  itemId,
  className,
  label,
  children,
}: {
  itemId: number
  className?: string
  /** For screen readers, when the text alone doesn't say which item */
  label?: string
  children: ReactNode
}) {
  const { saving, save } = useSaveAndReload()
  return (
    <Button
      variant="outline"
      className={className}
      disabled={saving}
      aria-label={label}
      onClick={() =>
        save(() => returnItem({ data: { itemId } }), "Danke, zurückgegeben")
      }
    >
      <Undo2Icon />
      {children}
    </Button>
  )
}
