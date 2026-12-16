import { cn } from "@/lib/utils"

// That an item is a consumable (UX-082, design "Etikett"): a property, not
// a status, so an angular shelf label in blue instead of a round pill

/**
 * The label; `short` says "Verbrauch" for tiles and rows, while screen
 * readers always hear the whole word
 */
export function ConsumableTag({
  short = false,
  className,
}: {
  short?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        "relative inline-flex h-6 shrink-0 items-center gap-1.5 bg-info-surface pr-2.5 pl-4 text-sm font-semibold whitespace-nowrap text-info",
        // The label's cut corner, pointing left
        "[clip-path:polygon(9px_0,100%_0,100%_100%,9px_100%,0_50%)]",
        className,
      )}
    >
      {/* The label's punched hole */}
      <span
        className="absolute top-1/2 left-1.5 size-1 -translate-y-1/2 rounded-full bg-card"
        aria-hidden="true"
      />
      <RefillIcon />
      {short ? (
        <>
          <span aria-hidden="true">Verbrauch</span>
          <span className="sr-only">Verbrauchsmaterial</span>
        </>
      ) : (
        "Verbrauchsmaterial"
      )}
    </span>
  )
}

/** Two arrows going round: it gets used up and refilled */
function RefillIcon() {
  return (
    <svg
      className="size-3.5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M3 21v-5h5" />
    </svg>
  )
}
