import { MinusIcon, PlusIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { ChangeType } from "@/src/app/types"
import {
  type DiffPart,
  fieldLabel,
  inlineTexts,
  type ListChange,
  listChange,
  shownFields,
  valueText,
  wordDiff,
} from "@/src/lib/changelogDiff"

const HEADINGS: Record<ChangeType, string> = {
  create: "Erstellte Werte:",
  delete: "Gelöschte Werte:",
  update: "Geänderte Werte:",
}

type RowType = "added" | "removed" | "changed"

const ROW_TYPE: Record<ChangeType, RowType> = {
  create: "added",
  delete: "removed",
  update: "changed",
}

/** The values a changelog entry created, deleted or changed */
export function ValueDiff({
  changeType,
  beforeValues,
  afterValues,
  changedFields,
}: {
  changeType: ChangeType
  beforeValues: Record<string, unknown> | null
  afterValues: Record<string, unknown> | null
  changedFields: string[] | null
}) {
  const fields = shownFields(
    changeType,
    beforeValues,
    afterValues,
    changedFields,
  )
  if (!fields) return null
  const type = ROW_TYPE[changeType]
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-muted-foreground mb-2">
        {HEADINGS[changeType]}
      </p>
      {fields.map((field) => (
        <DiffRow
          key={field}
          field={field}
          before={type === "added" ? null : beforeValues?.[field]}
          after={type === "removed" ? null : afterValues?.[field]}
          type={type}
        />
      ))}
    </div>
  )
}

/** One field: a list change, a word-by-word change, or old and new value */
function DiffRow({
  field,
  before,
  after,
  type,
}: {
  field: string
  before: unknown
  after: unknown
  type: RowType
}) {
  const beforeText = valueText(field, before)
  const afterText = valueText(field, after)
  if (type === "changed" && beforeText === afterText) return null

  const list = type === "changed" ? listChange(before, after) : null
  if (list) return <ListDiff field={field} change={list} />

  const texts = type === "changed" ? inlineTexts(before, after) : null
  if (texts) return <WordDiff field={field} parts={wordDiff(...texts)} />

  return (
    <OldAndNew
      field={field}
      before={beforeText}
      after={afterText}
      type={type}
    />
  )
}

function Field({ field, children }: { field: string; children: ReactNode }) {
  return (
    <div className="text-sm rounded-md overflow-hidden border">
      <div className="bg-muted/50 px-3 py-1.5 border-b">
        <span className="font-medium text-sm">{fieldLabel(field)}</span>
      </div>
      {children}
    </div>
  )
}

const REMOVED = "bg-red-500/30 text-red-700 dark:text-red-300 line-through"
const ADDED = "bg-green-500/30 text-green-700 dark:text-green-300"
const CHIP = "inline-flex items-center px-2 py-0.5 rounded text-sm"

function ListDiff({ field, change }: { field: string; change: ListChange }) {
  const chips = (values: string[], kind: string, className: string) =>
    values.map((value, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: static list, values may repeat
      <span key={`${kind}-${i}`} className={`${CHIP} ${className}`}>
        {value}
      </span>
    ))
  return (
    <Field field={field}>
      <div className="px-3 py-2 flex flex-wrap gap-1">
        {chips(change.removed, "removed", REMOVED)}
        {chips(change.unchanged, "unchanged", "bg-muted")}
        {chips(change.added, "added", ADDED)}
      </div>
    </Field>
  )
}

const PART_CLASS: Record<DiffPart["type"], string> = {
  removed: REMOVED,
  added: ADDED,
  unchanged: "",
}

function WordDiff({ field, parts }: { field: string; parts: DiffPart[] }) {
  return (
    <Field field={field}>
      <div className="px-3 py-2">
        <span className="break-all whitespace-pre-wrap text-sm">
          {parts.map((part, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list, values may repeat
            <span key={i} className={PART_CLASS[part.type]}>
              {part.text}
            </span>
          ))}
        </span>
      </div>
    </Field>
  )
}

function OldAndNew({
  field,
  before,
  after,
  type,
}: {
  field: string
  before: string
  after: string
  type: RowType
}) {
  return (
    <Field field={field}>
      <div className="divide-y">
        {type !== "added" && (
          <div className="flex items-start gap-2 px-3 py-2 bg-red-500/10">
            <MinusIcon className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span className="text-red-700 dark:text-red-300 break-all whitespace-pre-wrap text-sm">
              {before}
            </span>
          </div>
        )}
        {type !== "removed" && (
          <div className="flex items-start gap-2 px-3 py-2 bg-green-500/10">
            <PlusIcon className="w-4 h-4 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
            <span className="text-green-700 dark:text-green-300 break-all whitespace-pre-wrap text-sm">
              {after}
            </span>
          </div>
        )}
      </div>
    </Field>
  )
}
