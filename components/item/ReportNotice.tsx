import type { ReactElement, ReactNode } from "react"

/** A report about the item that everyone should notice (UX-047) */
export function ReportNotice({
  label,
  icon,
  children,
  note,
  action,
}: {
  label: string
  icon: ReactElement
  children: ReactNode
  /** What the reporter wrote, e.g. what to reorder (STOCK-003) */
  note?: string | null
  /** A button below the text, e.g. to give a borrowed item back */
  action?: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="rounded-lg bg-warning-surface p-3 [&_svg]:size-5 [&_svg]:shrink-0"
    >
      <p className="flex items-center gap-2 font-semibold text-warning">
        {icon}
        {label}
      </p>
      <p className="mt-1 text-sm">{children}</p>
      {note && (
        <p className="mt-2 text-sm whitespace-pre-wrap wrap-anywhere">
          <span className="font-semibold">Notiz:</span> {note}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </section>
  )
}
