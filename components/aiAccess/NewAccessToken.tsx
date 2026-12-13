import { useId } from "react"
import { CopyField } from "./CopyField"

/** A token just created (AI-006), shown this once */
export function NewAccessToken({
  name,
  token,
}: {
  name: string
  token: string
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="grid grid-cols-1 gap-3 rounded-xl border border-brand bg-card p-4"
    >
      <h2 id={headingId} className="text-lg font-semibold">
        Neuer Zugang „{name}“
      </h2>
      <p className="text-sm">
        Er ist <strong>nur jetzt</strong> zu sehen. Er ist schon in Schritt 1
        unten eingesetzt. Gib ihn niemandem weiter: Wer ihn hat, kann das
        Inventar in deinem Namen ändern.
      </p>
      <CopyField label="Zugang" value={token} />
    </section>
  )
}
