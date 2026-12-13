import { isAnnounced, isOverdue, lendingLine } from "@/src/lib/lending"

/** When a lending ends or starts, marked when it's overdue */
export function DueText({
  lending,
  now = new Date(),
}: {
  lending: { startedAt: Date; dueAt: Date }
  now?: Date
}) {
  const overdue = !isAnnounced(lending, now) && isOverdue(lending, now)
  return (
    <span
      className={overdue ? "font-medium text-warning" : "text-muted-foreground"}
    >
      {lendingLine(lending, now)}
    </span>
  )
}
