import { ItemThumb } from "@components/item/ItemThumb"
import { ChevronDownIcon, LayersIcon } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { groupTogether } from "@/src/lib/lending"

type Listed = {
  id: number
  together: string | null
  /** What a group is for (LEND-010) */
  title: string | null
  item: { name: string; imagePath: string | null }
}

/**
 * Lendings as a list, those lent together (LEND-006) framed as one group
 * under "Zusammen ausgeliehen", collapsed to one line until opened
 */
export function LendingList<T extends Listed>({
  lendings,
  row,
  line,
  who,
  groupAction,
}: {
  lendings: T[]
  row: (lending: T) => ReactNode
  /** When a lending ends, for a collapsed group: its most urgent one */
  line: (lending: T) => ReactNode
  /** Who borrowed it, for a collapsed group; none on one's own page */
  who?: (lending: T) => string
  /** A step for the whole group, e.g. give all back (LEND-008) */
  groupAction?: (group: T[]) => ReactNode
}) {
  return (
    <ul className="grid gap-2">
      {groupTogether(lendings).map((group) => {
        const [first] = group
        // Groups are never empty; there is nothing to show for one that is
        if (first === undefined) return null
        return (
          <li key={first.id}>
            {group.length === 1 ? (
              row(first)
            ) : (
              <LentTogether
                first={first}
                group={group}
                row={row}
                line={line}
                who={who}
                action={groupAction?.(group)}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}

function LentTogether<T extends Listed>({
  first,
  group,
  row,
  line,
  who,
  action,
}: {
  /** The group's first lending, which stands for the whole group */
  first: T
  group: T[]
  row: (lending: T) => ReactNode
  line: (lending: T) => ReactNode
  who?: (lending: T) => string
  action?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const { title } = first
  const label = [`Zusammen ausgeliehen: ${group.length} Items`, title]
    .filter(Boolean)
    .join(", ")
  return (
    <section
      aria-label={label}
      className="grid gap-2 rounded-2xl border-2 border-dashed p-2"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-lg px-1 text-left hover:bg-muted"
      >
        <LayersIcon className="size-5 shrink-0" aria-hidden="true" />
        <span className="grid min-w-0 flex-1">
          {title && (
            <span className="font-semibold wrap-anywhere">{title}</span>
          )}
          <span className="text-sm font-semibold text-muted-foreground">
            Zusammen ausgeliehen · {group.length} Items
          </span>
          {!open && (
            <>
              {/* Photos say more at a glance than names (LEND-006) */}
              <span className="my-1 flex flex-wrap gap-1" aria-hidden="true">
                {group.map(({ id, item }) => (
                  <ItemThumb key={id} item={item} />
                ))}
              </span>
              <span className="sr-only">
                {group.map(({ item }) => item.name).join(", ")}
              </span>
              {who && (
                <span className="font-semibold wrap-anywhere">
                  {who(first)}
                </span>
              )}
              <span className="text-sm">{line(first)}</span>
            </>
          )}
        </span>
        <ChevronDownIcon
          className={`size-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {action && <div className="grid">{action}</div>}
      <ul id={id} hidden={!open} className="grid gap-2">
        {group.map((lending) => (
          <li key={lending.id}>{row(lending)}</li>
        ))}
      </ul>
    </section>
  )
}
