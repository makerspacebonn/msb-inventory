/** Whether a lending should be back by now */
export function isOverdue({ dueAt }: { dueAt: Date }, now: Date): boolean {
  return dueAt.getTime() < now.getTime()
}

/** Whether a lending is announced, still to start (LEND-004) */
export function isAnnounced(
  { startedAt }: { startedAt: Date },
  now: Date,
): boolean {
  return startedAt.getTime() > now.getTime()
}

/** Lendings under way first, due first; then those announced, soonest first */
export function byUrgency<T extends { startedAt: Date; dueAt: Date }>(
  lendings: T[],
  now: Date,
): T[] {
  const key = (lending: T): [number, number] =>
    isAnnounced(lending, now)
      ? [1, lending.startedAt.getTime()]
      : [0, lending.dueAt.getTime()]
  return [...lendings].sort((a, b) => {
    const [ka, kb] = [key(a), key(b)]
    return ka[0] - kb[0] || ka[1] - kb[1]
  })
}

/**
 * Lendings in their order, those lent together (LEND-006) in one group
 * where the first of them is; one alone is a group of its own
 */
export function groupTogether<T extends { together: string | null }>(
  lendings: T[],
): T[][] {
  const groups: T[][] = []
  const byKey = new Map<string, T[]>()
  for (const lending of lendings) {
    const known = lending.together && byKey.get(lending.together)
    if (known) {
      known.push(lending)
      continue
    }
    const group = [lending]
    groups.push(group)
    if (lending.together) byKey.set(lending.together, group)
  }
  return groups
}
