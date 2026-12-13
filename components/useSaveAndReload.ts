import { useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { showError } from "@/src/lib/showError"

/**
 * Saves a change (an item reported missing, a group renamed), reloads the
 * page's data and thanks with a toast. `saving` is true meanwhile, so
 * buttons can't send it twice; `save` tells whether it worked. `failed`
 * says what didn't work, when the general message is too vague
 */
export function useSaveAndReload() {
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const save = async (
    change: () => Promise<unknown>,
    thanks: string,
    failed = "Das konnte nicht gespeichert werden.",
  ): Promise<boolean> => {
    setSaving(true)
    try {
      await change()
      await router.invalidate()
      toast.success(thanks)
      return true
    } catch (error) {
      showError(error, failed)
      return false
    } finally {
      setSaving(false)
    }
  }

  return { saving, save }
}
