// Items collected to lend together (LEND-006). Kept on this device in
// localStorage: only item ids, nothing about people

export const LENDING_LIST_KEY = "lending-list"

/** The ids stored, if they are a list of ids; anything else is no list */
export function parseLendingList(stored: string | null): number[] {
  if (!stored) return []
  try {
    const value: unknown = JSON.parse(stored)
    if (!Array.isArray(value)) return []
    const ids = value.filter(
      (id): id is number => Number.isInteger(id) && id > 0,
    )
    return [...new Set(ids)]
  } catch {
    return []
  }
}

/** "3,7,12" for the lending page's address */
export function lendingListParam(ids: number[]): string {
  return ids.join(",")
}

/** The ids in the lending page's address; anything else is left out */
export function parseLendingParam(param: unknown): number[] {
  if (typeof param === "number") return parseLendingList(`[${param}]`)
  if (typeof param !== "string") return []
  const ids = param
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0)
  return [...new Set(ids)]
}

const listeners = new Set<() => void>()
let cached: { stored: string | null; ids: number[] } = {
  stored: null,
  ids: [],
}
const NONE: number[] = []

/** The collected ids; the same array until they change */
export function getLendingList(): number[] {
  const stored = localStorage.getItem(LENDING_LIST_KEY)
  if (stored !== cached.stored) {
    cached = { stored, ids: parseLendingList(stored) }
  }
  return cached.ids
}

/** On the server nothing is collected */
export function getServerLendingList(): number[] {
  return NONE
}

export function setLendingList(ids: number[]): void {
  if (ids.length === 0) localStorage.removeItem(LENDING_LIST_KEY)
  else localStorage.setItem(LENDING_LIST_KEY, JSON.stringify(ids))
  for (const listener of listeners) listener()
}

/** Calls back on changes here and in other tabs */
export function subscribeLendingList(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === LENDING_LIST_KEY) listener()
  }
  listeners.add(listener)
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}
