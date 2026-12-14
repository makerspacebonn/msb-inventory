import { useState } from "react"
import { toast } from "sonner"
import { describeImageFn } from "@/src/actions/aiActions"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"
import type { ItemFormData } from "@/src/lib/itemSchema"
import { showError } from "@/src/lib/showError"

/**
 * The AI analysis of the item's pictures. `onStart` runs at every start,
 * `onResult` with the AI's suggestion; while it runs, `analysing` is set
 */
export function usePhotoAnalysis({
  onStart,
  onResult,
}: {
  onStart: () => void
  onResult: (ai: ItemSuggestion) => Promise<void>
}) {
  const [analysing, setAnalysing] = useState(false)

  const analyse = async (pictures: NonNullable<ItemFormData["pictures"]>) => {
    setAnalysing(true)
    onStart()
    try {
      if (pictures.length === 0) {
        toast.error("Kein Bild vorhanden")
        return
      }
      const result = await describeImageFn({ data: { pictures } })
      const ai = Array.isArray(result) ? result[0] : result
      await onResult(ai)
    } catch (error) {
      showError(error, "Fehler bei der KI-Analyse")
    } finally {
      setAnalysing(false)
    }
  }

  return { analysing, analyse }
}
