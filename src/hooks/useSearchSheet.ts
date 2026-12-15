import { useRouter, useRouterState } from "@tanstack/react-router"
import { useCallback } from "react"

declare module "@tanstack/history" {
  interface HistoryState {
    /** The full-screen search is open on top of this page (UX-071) */
    searchSheet?: boolean
  }
}

/**
 * Whether the full-screen search on phones is open. It is a history entry
 * of its own, so the back button closes it; a result opened from it
 * replaces that entry
 */
export function useSearchSheet() {
  const router = useRouter()
  const isOpen = useRouterState({
    select: (state) => state.location.state.searchSheet === true,
  })

  const open = useCallback(() => {
    if (router.state.location.state.searchSheet) return
    router.history.push(router.state.location.href, { searchSheet: true })
  }, [router])

  const close = useCallback(() => {
    if (router.state.location.state.searchSheet) router.history.back()
  }, [router])

  return { isOpen, open, close }
}
