import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { toast } from "sonner"
import { changeLabelSheet, fetchLabelSheet } from "@/src/actions/labelActions"
import { useAuth } from "@/src/context/AuthContext"
import {
  applyLabelSheetChange,
  EMPTY_LABEL_SHEET,
  type LabelEntry,
  type LabelEntryKind,
  type LabelSheetChange,
  type LabelSheetState,
} from "@/src/lib/labelSheetState"

// The list of labels for the next label sheet. It belongs to the logged-in
// user and is stored on the server, so it is the same on every device:
// collect on the phone while walking through the space, print on the
// computer. Changes show right away and are sent to the server one after
// the other; the server's answer to the last one is what counts.

export type { LabelEntry, LabelEntryKind }

type LabelSheetContextValue = LabelSheetState & {
  /** Number of labels, counting copies */
  labelCount: number
  has: (kind: LabelEntryKind, id: number) => boolean
  /** Adds entries that aren't on the list yet */
  add: (entries: Omit<LabelEntry, "copies">[]) => void
  remove: (kind: LabelEntryKind, id: number) => void
  setCopies: (kind: LabelEntryKind, id: number, copies: number) => void
  clear: () => void
  /** While collecting, item and location pages offer adding them */
  setCollecting: (collecting: boolean) => void
  /** The next free label on a sheet type */
  startFor: (templateId: string) => number
  setStart: (templateId: string, start: number) => void
}

// Where the list and the next free labels were kept per browser before
// PRINT-007; moved to the server once, then removed
const OLD_LIST_KEY = "msb-label-sheet"
const OLD_SETTINGS_KEY = "msb-label-sheet-settings"

const LabelSheetContext = createContext<LabelSheetContextValue | null>(null)

export function LabelSheetProvider({ children }: { children: ReactNode }) {
  const { isLoggedIn } = useAuth()
  const [state, setState] = useState<LabelSheetState>(EMPTY_LABEL_SHEET)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const pending = useRef(0)

  const reload = useCallback(async () => {
    if (pending.current > 0) return
    try {
      const stored = await fetchLabelSheet()
      // A change made while loading wins; its answer brings the sheet
      if (pending.current === 0) setState(stored)
    } catch {
      // Keep showing what we have; the next visit tries again
    }
  }, [])

  const change = useCallback(
    (next: LabelSheetChange) => {
      setState((prev) => applyLabelSheetChange(prev, next))
      pending.current++
      const send = async () => {
        let failed = false
        try {
          const stored = await changeLabelSheet({ data: next })
          if (pending.current === 1) setState(stored)
        } catch {
          failed = true
          toast.error("Der Etikettenbogen konnte nicht gespeichert werden")
        } finally {
          pending.current--
        }
        // Show what is really stored instead of the change that failed
        if (failed && pending.current === 0) await reload()
      }
      queue.current = queue.current.then(send)
    },
    [reload],
  )

  useEffect(() => {
    if (!isLoggedIn) {
      setState(EMPTY_LABEL_SHEET)
      return
    }
    reload().then(() => moveOldBrowserSheet(change))
    // Show what was collected on another device when coming back
    const onVisible = () => {
      if (document.visibilityState === "visible") reload()
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [isLoggedIn, reload, change])

  const has = useCallback(
    (kind: LabelEntryKind, id: number) =>
      state.entries.some((entry) => entry.kind === kind && entry.id === id),
    [state.entries],
  )

  const value = useMemo<LabelSheetContextValue>(
    () => ({
      ...state,
      labelCount: state.entries.reduce((sum, entry) => sum + entry.copies, 0),
      has,
      add: (entries) => change({ type: "add", entries }),
      remove: (kind, id) => change({ type: "remove", kind, id }),
      setCopies: (kind, id, copies) =>
        change({ type: "setCopies", kind, id, copies }),
      clear: () => change({ type: "clear" }),
      setCollecting: (collecting) =>
        change({ type: "setCollecting", collecting }),
      startFor: (templateId) => state.startByTemplate[templateId] ?? 0,
      setStart: (templateId, start) =>
        change({ type: "setStart", templateId, start }),
    }),
    [state, has, change],
  )

  return (
    <LabelSheetContext.Provider value={value}>
      {children}
    </LabelSheetContext.Provider>
  )
}

/** Moves a list and next free labels kept in this browser to the server */
function moveOldBrowserSheet(change: (next: LabelSheetChange) => void) {
  try {
    const list = JSON.parse(localStorage.getItem(OLD_LIST_KEY) ?? "null")
    if (list && Array.isArray(list.entries) && list.entries.length > 0) {
      change({
        type: "add",
        entries: list.entries
          .filter(
            (e: Partial<LabelEntry>) =>
              (e.kind === "item" || e.kind === "location") &&
              Number.isInteger(e.id) &&
              typeof e.name === "string",
          )
          .map(({ kind, id, name }: LabelEntry) => ({ kind, id, name })),
      })
    }
    localStorage.removeItem(OLD_LIST_KEY)

    const settings = JSON.parse(
      localStorage.getItem(OLD_SETTINGS_KEY) ?? "null",
    )
    if (settings?.startByTemplate) {
      for (const [templateId, start] of Object.entries(
        settings.startByTemplate,
      )) {
        if (typeof start === "number" && Number.isInteger(start) && start > 0)
          change({ type: "setStart", templateId, start })
      }
      delete settings.startByTemplate
      localStorage.setItem(OLD_SETTINGS_KEY, JSON.stringify(settings))
    }
  } catch {
    // Unreadable or blocked storage: nothing to move
  }
}

export function useLabelSheet() {
  const context = useContext(LabelSheetContext)
  if (!context) {
    throw new Error("useLabelSheet must be used within LabelSheetProvider")
  }
  return context
}
