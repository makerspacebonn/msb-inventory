// Which lines of a chart the legend has hidden. At least one line always
// stays visible, so the chart is never empty

/** Whether the line with this key may be hidden: it is visible, and not the last */
export function canHide(
  hidden: ReadonlySet<string>,
  key: string,
  keys: readonly string[],
): boolean {
  const visible = keys.filter((k) => !hidden.has(k))
  return visible.includes(key) && visible.length > 1
}

/** The hidden lines after a click on a line's legend entry */
export function toggleHidden(
  hidden: ReadonlySet<string>,
  key: string,
  keys: readonly string[],
): Set<string> {
  const next = new Set(hidden)
  if (next.has(key)) next.delete(key)
  else if (canHide(hidden, key, keys)) next.add(key)
  return next
}
