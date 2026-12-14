import { useRef, useState } from "react"
import { fetchSimilarItems } from "@/src/actions/itemActions"
import type { Item } from "@/src/app/types"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"
import { hasUnseenItems, similarItemsQuery } from "@/src/lib/itemSubmit"

/**
 * "Is it one of those?" (UX-020): similar items, and how to go on when none
 * of them is it. The dialog opens again only for items not shown yet
 */
export function useSimilarItems() {
  const [similar, setSimilar] = useState<{
    items: Item[]
    onDismiss: () => void
  } | null>(null)
  // Items already shown
  const seen = useRef(new Set<number>())

  const close = () => setSimilar(null)

  /**
   * Looks for similar items; shows them if any wasn't shown yet and returns
   * whether the dialog opened. A failed lookup never stops adding an item
   */
  const show = async (
    name: string,
    ai: ItemSuggestion | null,
    onDismiss: () => void = close,
  ) => {
    let items: Item[]
    try {
      items = await fetchSimilarItems({ data: similarItemsQuery(name, ai) })
    } catch {
      return false
    }
    if (!hasUnseenItems(items, seen.current)) return false
    for (const item of items) seen.current.add(item.id)
    setSimilar({ items, onDismiss })
    return true
  }

  return { similar, show, close }
}
