/**
 * Changelog snapshots are JSON, so an item's dates come back as strings.
 * Turns them into dates again, so undo can write them to the database
 */
export function reviveItemDates(
  saved: Record<string, unknown>,
): Record<string, unknown> {
  const revived = { ...saved }
  for (const key of [
    "createdAt",
    "missingSince",
    "usedUpSince",
    "orderedSince",
  ]) {
    const value = revived[key]
    if (typeof value === "string") revived[key] = new Date(value)
  }
  return revived
}
