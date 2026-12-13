import { useEffect, useRef, useState } from "react"
import { useDebounce } from "./useDebounce"

/** How long typing must pause before a search starts */
export const SEARCH_PAUSE_MS = 250

export type SearchState<T> =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "failed" }
  | { kind: "found"; results: T }

/**
 * Searches as someone types, the same way everywhere (ARCH-017): only
 * after a short pause, only the newest query's answer counts, a failure
 * is a state of its own, and earlier results stay until new ones arrive
 */
export function useSearch<T>(
  query: string,
  search: (query: string) => Promise<T>,
): SearchState<T> {
  const trimmed = query.trim()
  const paused = useDebounce(trimmed, SEARCH_PAUSE_MS)
  const [state, setState] = useState<SearchState<T>>({ kind: "idle" })
  // The newest function, without starting a search when only it changes
  const searchRef = useRef(search)
  searchRef.current = search

  useEffect(() => {
    if (!paused) {
      setState({ kind: "idle" })
      return
    }
    let newest = true
    setState((before) =>
      before.kind === "found" ? before : { kind: "searching" },
    )
    searchRef.current(paused).then(
      (results) => newest && setState({ kind: "found", results }),
      () => newest && setState({ kind: "failed" }),
    )
    return () => {
      newest = false
    }
  }, [paused])

  if (!trimmed) return { kind: "idle" }
  // Typed, but the pause hasn't come yet
  if (state.kind === "idle") return { kind: "searching" }
  return state
}
