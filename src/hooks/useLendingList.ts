import { useSyncExternalStore } from "react"
import {
  getLendingList,
  getServerLendingList,
  setLendingList,
  subscribeLendingList,
} from "@/src/lib/lendingList"

/** The items collected on this device to lend together (LEND-006) */
export function useLendingList() {
  const ids = useSyncExternalStore(
    subscribeLendingList,
    getLendingList,
    getServerLendingList,
  )
  return {
    ids,
    has: (id: number) => ids.includes(id),
    toggle: (id: number) =>
      setLendingList(
        ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id],
      ),
    remove: (gone: number[]) =>
      setLendingList(ids.filter((id) => !gone.includes(id))),
  }
}
