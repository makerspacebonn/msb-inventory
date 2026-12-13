import { useSaveAndReload } from "@components/useSaveAndReload"
import { useState } from "react"
import { setVisitorsSeeLocations } from "@/src/actions/settingsActions"

/**
 * Whether visitors who are not logged in see where things are (PRIV-009).
 * On while not every member has a login yet
 */
export function VisitorLocationsSwitch({ allowed }: { allowed: boolean }) {
  const { saving, save } = useSaveAndReload()
  // Shown at once, and set back if saving fails
  const [checked, setChecked] = useState(allowed)

  const change = async (next: boolean) => {
    setChecked(next)
    const saved = await save(
      () => setVisitorsSeeLocations({ data: { allowed: next } }),
      next
        ? "Besucher sehen jetzt, wo Dinge liegen"
        : "Besucher sehen jetzt nicht mehr, wo Dinge liegen",
      "Die Einstellung konnte nicht gespeichert werden.",
    )
    if (!saved) setChecked(!next)
  }

  return (
    <div className="grid gap-1">
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          checked={checked}
          disabled={saving}
          onChange={(e) => change(e.target.checked)}
        />
        Besucher sehen, wo Dinge liegen
      </label>
      <p className="text-sm text-muted-foreground">
        Ausgeschaltet sehen nur angemeldete Mitglieder Orte, Wege und Ortsfotos.
        Wer ohne Anmeldung einen Ort öffnet, wird gebeten, sich anzumelden.
      </p>
    </div>
  )
}
