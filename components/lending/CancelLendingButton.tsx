import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { XIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cancelLending } from "@/src/actions/lendingActions"

/** Calls off an announced lending before it starts (LEND-004) */
export function CancelLendingButton({
  lendingId,
  className,
  label,
  children,
}: {
  lendingId: number
  className?: string
  /** For screen readers, when the text alone doesn't say which lending */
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
        save(() => cancelLending({ data: { lendingId } }), "Abgesagt")
      }
    >
      <XIcon />
      {children}
    </Button>
  )
}
