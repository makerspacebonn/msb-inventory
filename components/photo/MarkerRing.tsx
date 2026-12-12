import type { CSSProperties } from "react"

/**
 * The green ring that marks where something is in a photo; its middle sits
 * at `at`. It keeps its size however the photo is shown
 */
export function MarkerRing({
  at,
  testId,
}: {
  at: Pick<CSSProperties, "left" | "top">
  testId?: string
}) {
  return (
    <span
      data-testid={testId}
      aria-hidden="true"
      className="pointer-events-none absolute size-9 -translate-1/2 rounded-full border-[3px] border-brand shadow-[0_0_0_2px_white]"
      style={at}
    />
  )
}
