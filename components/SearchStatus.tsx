import type { SearchState } from "@/src/hooks/useSearch"

/**
 * What a search says while it runs or when it failed (ARCH-017); found
 * results are shown by each search itself
 */
export function SearchStatus({
  search,
  className = "text-sm",
}: {
  search: SearchState<unknown>
  className?: string
}) {
  if (search.kind === "searching") {
    return <p className={`text-muted-foreground ${className}`}>Suche...</p>
  }
  if (search.kind === "failed") {
    return (
      <p role="alert" className={`text-destructive ${className}`}>
        Die Suche hat nicht geklappt. Bitte versuch es noch einmal.
      </p>
    )
  }
  return null
}
