import type { ItemGroupKind } from "@server/app/types"
import { GROUP_KIND_HINT, GROUP_KIND_LABEL } from "@/src/lib/itemGroups"

const KINDS: ItemGroupKind[] = ["set", "system"]

/** Chooses whether a group is a set or a system (UX-039) */
export function GroupKindFields({
  value,
  onChange,
}: {
  value: ItemGroupKind
  onChange: (kind: ItemGroupKind) => void
}) {
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">Art</legend>
      {KINDS.map((kind) => (
        <label key={kind} className="flex min-h-11 items-center gap-2 py-1">
          <input
            type="radio"
            name="group-kind"
            className="size-5 shrink-0"
            checked={value === kind}
            onChange={() => onChange(kind)}
          />
          <span>
            <span className="block font-medium">{GROUP_KIND_LABEL[kind]}</span>
            <span className="block text-sm text-muted-foreground">
              {GROUP_KIND_HINT[kind]}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
