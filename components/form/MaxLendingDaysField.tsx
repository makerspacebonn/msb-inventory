import { FieldError, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"
import type { ComponentProps } from "react"
import { MAX_LENDING_DAYS } from "@/src/lib/itemSchema"
import { DEFAULT_LENDING_DAYS } from "@/src/lib/lending"

/**
 * How many days an item may be away (LEND-002): a number, or "Ohne Grenze"
 * on purpose. An empty field stays a missing number, not "no limit"
 */
export function MaxLendingDaysField({
  name,
  value,
  onChange,
  onBlur,
  errors,
}: {
  name: string
  /** null: no limit */
  value: number | null | undefined
  onChange: (days: number | null) => void
  onBlur: () => void
  errors: ComponentProps<typeof FieldError>["errors"]
}) {
  const unlimited = value === null
  const shown = value === null || value === undefined || Number.isNaN(value)
  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={name}>Höchstens so viele Tage</FieldLabel>
      <Input
        id={name}
        name={name}
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_LENDING_DAYS}
        className="w-32"
        disabled={unlimited}
        value={shown ? "" : value}
        onBlur={onBlur}
        onChange={(e) => onChange(e.target.valueAsNumber)}
        aria-invalid={(errors?.length ?? 0) > 0}
      />
      <FieldError errors={errors} />
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          checked={unlimited}
          onChange={(e) =>
            onChange(e.target.checked ? null : DEFAULT_LENDING_DAYS)
          }
        />
        Ohne Grenze
      </label>
    </div>
  )
}
