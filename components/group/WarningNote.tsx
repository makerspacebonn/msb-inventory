import { TriangleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** A short warning about where a set's parts are (UX-039) */
export function WarningNote({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-sm font-medium text-warning",
        className,
      )}
    >
      <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}
