import type { ReactElement, ReactNode } from "react"

/** A report about the item that everyone should notice (UX-047) */
export function ReportNotice({
  label,
  icon,
  children,
}: {
  label: string
  icon: ReactElement
  children: ReactNode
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
    </section>
  )
}
