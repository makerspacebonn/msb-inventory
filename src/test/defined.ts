/**
 * The value, or a failing test when it is missing: narrows lookups into lists
 * and maps (`noUncheckedIndexedAccess`) without a non-null assertion
 */
export function defined<T>(value: T | undefined, what = "value"): T {
  if (value === undefined) throw new Error(`Expected ${what} to be defined`)
  return value
}
