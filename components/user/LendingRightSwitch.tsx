import { useRouter } from "@tanstack/react-router"
import { useState } from "react"
import { toast } from "sonner"
import { setLendingRight } from "@/src/actions/userActions"
import { showError } from "@/src/lib/showError"

/**
 * Gives or takes the right to manage all lendings (LEND-003). Admins have
 * it anyway, so for them the box is ticked and can't be changed
 */
export function LendingRightSwitch({
  userId,
  allowed,
  isAdmin,
}: {
  userId: string
  allowed: boolean
  isAdmin: boolean
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  // Shown at once, and set back if saving fails
  const [checked, setChecked] = useState(allowed)

  const change = async (next: boolean) => {
    setSaving(true)
    setChecked(next)
    try {
      await setLendingRight({ data: { userId, allowed: next } })
      toast.success(
        next
          ? "Darf jetzt Ausleihen verwalten"
          : "Darf keine Ausleihen mehr verwalten",
      )
      await router.invalidate()
    } catch (error) {
      setChecked(!next)
      showError(error, "Das Recht konnte nicht geändert werden.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-1">
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          checked={isAdmin || checked}
          disabled={isAdmin || saving}
          onChange={(e) => change(e.target.checked)}
        />
        Darf Ausleihen verwalten
      </label>
      <p className="text-sm text-muted-foreground">
        {isAdmin
          ? "Als Admin sowieso."
          : "Sieht alle Ausleihen und wer sie hat, und kann Rückgaben verschieben."}
      </p>
    </div>
  )
}
