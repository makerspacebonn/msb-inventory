import { useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { showError } from "@/src/lib/showError"

/**
 * Saves a report about an item (missing, used up) and reloads the page's
 * data; `saving` is true meanwhile, so buttons can't send it twice
 */
export function useItemReport() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const report = async (save: () => Promise<unknown>, thanks: string) => {
    setSaving(true)
    try {
      await save()
      await router.invalidate()
      toast.success(thanks)
    } catch (error) {
      showError(error, "Das konnte nicht gespeichert werden.")
    } finally {
      setSaving(false)
    }
  }

  return { saving, report }
}
