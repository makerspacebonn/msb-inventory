import { cn } from "@/lib/utils"
import type { ItemStatus } from "@/src/lib/itemStatus"

// The styleguide's status labels (UX-072): "Achtung" for missing items,
// "Neutral" (dashed) for used-up items and items without a place. Each has
// its own shape besides the colour, so they can be told apart without it

const PILLS: Record<
  ItemStatus,
  { label: string; look: "warning" | "neutral" }
> = {
  missing: { label: "Vermisst", look: "warning" },
  usedUp: { label: "Leer", look: "neutral" },
  noPlace: { label: "Kein Ort", look: "neutral" },
}

export function StatusPill({ status }: { status: ItemStatus }) {
  const { label, look } = PILLS[status]
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-bold whitespace-nowrap",
        look === "warning"
          ? "bg-warning-surface text-warning"
          : "border border-dashed border-muted-foreground bg-card text-muted-foreground",
      )}
    >
      {look === "warning" ? (
        // Two bars, like a pause sign
        <span
          className="block h-2.5 w-2 border-x-[2.5px] border-current"
          aria-hidden="true"
        />
      ) : (
        <span
          className="block size-2 rounded-full border-[1.5px] border-current"
          aria-hidden="true"
        />
      )}
      {label}
    </span>
  )
}

/** The labels side by side, or nothing */
export function StatusPills({
  statuses,
  className,
}: {
  statuses: ItemStatus[]
  className?: string
}) {
  if (statuses.length === 0) return null
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {statuses.map((status) => (
        <StatusPill key={status} status={status} />
      ))}
    </span>
  )
}
