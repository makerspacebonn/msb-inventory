import { useState } from "react"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"

/**
 * The AI's (or the barcode's) suggestions for the item form, and which of
 * them were used or dismissed already, by field
 */
export function useAiSuggestions() {
  const [data, setData] = useState<ItemSuggestion | null>(null)
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  return {
    data,
    set: setData,
    /** Shows every suggestion again, e.g. before a new analysis */
    resetDismissed: () => setDismissed(new Set()),
    dismiss: (key: string) => setDismissed((prev) => new Set([...prev, key])),
    isDismissed: (key: string) => dismissed.has(key),
  }
}

export type AiSuggestions = ReturnType<typeof useAiSuggestions>
