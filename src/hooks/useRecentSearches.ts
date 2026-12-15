import { useCallback, useEffect, useState } from "react"
import {
  parseRecentSearches,
  RECENT_SEARCHES_KEY,
  withoutRecentSearch,
  withRecentSearch,
} from "@/src/lib/recentSearches"

/** The last searches on this device (UX-071); empty until read */
export function useRecentSearches() {
  const [searches, setSearches] = useState<string[]>([])

  useEffect(() => {
    setSearches(parseRecentSearches(readStored()))
  }, [])

  const change = useCallback((next: (list: string[]) => string[]) => {
    const list = next(parseRecentSearches(readStored()))
    setSearches(list)
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(list))
    } catch {
      // Storage full or off: the list is only a convenience
    }
  }, [])

  const add = useCallback(
    (search: string) => change((list) => withRecentSearch(list, search)),
    [change],
  )
  const remove = useCallback(
    (search: string) => change((list) => withoutRecentSearch(list, search)),
    [change],
  )
  return { searches, add, remove }
}

function readStored(): string | null {
  try {
    return localStorage.getItem(RECENT_SEARCHES_KEY)
  } catch {
    return null
  }
}
