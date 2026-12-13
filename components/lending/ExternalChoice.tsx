import { ChoicePair } from "@components/lending/ChoicePair"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { useId } from "react"

/** An external party a lending is recorded for (LEND-005) */
export type External = { name: string; contact: string }

/** For a lending admin: is it for them, or for someone without an account? */
export function ExternalChoice({
  value,
  onChange,
}: {
  value: External | null
  onChange: (value: External | null) => void
}) {
  const nameId = useId()
  const contactId = useId()
  return (
    <div className="grid gap-3">
      <ChoicePair
        legend="Für wen"
        first={{ label: "Für mich" }}
        second={{ label: "Für Externe" }}
        secondChosen={value !== null}
        onChoose={(external) =>
          onChange(external ? (value ?? { name: "", contact: "" }) : null)
        }
      />
      {value && (
        <>
          <div className="grid gap-2">
            <Label htmlFor={nameId}>Name</Label>
            <Input
              id={nameId}
              required
              maxLength={200}
              value={value.name}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={contactId}>Telefon oder E-Mail</Label>
            <Input
              id={contactId}
              required
              maxLength={200}
              value={value.contact}
              onChange={(e) => onChange({ ...value, contact: e.target.value })}
            />
          </div>
        </>
      )}
    </div>
  )
}
