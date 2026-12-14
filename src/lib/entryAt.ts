/**
 * The entry at an index of a list or table the code built to size itself,
 * such as a matrix in a calculation. A missing entry there is a bug, so this
 * throws instead of going on with `undefined` (ARCH-010). Not for data from
 * outside: there a missing entry is a case to handle
 */
export function entryAt<T>(list: readonly T[], index: number): T {
  const value = list[index]
  if (value === undefined) {
    throw new Error(`No entry at ${index} of ${list.length}`)
  }
  return value
}
