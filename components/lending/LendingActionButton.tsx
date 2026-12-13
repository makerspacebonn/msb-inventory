import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import type { ReactNode } from "react"

/**
 * One step on a lending (give back, call off, take back): runs it, says
 * so and loads the page again
 */
export function LendingActionButton({
  run,
  done,
  icon,
  className,
  label,
  children,
}: {
  run: () => Promise<unknown>
  /** What the toast says afterwards */
  done: string
  icon: ReactNode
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
      onClick={() => save(run, done)}
    >
      {icon}
      {children}
    </Button>
  )
}
