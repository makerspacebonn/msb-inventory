// Values a test reads from lists and maps may be missing (ARCH-010); these
// helpers stop the test right there with a clear message, instead of a
// later "cannot read properties of undefined" or a check that passes on
// nothing

/** The value, or the test stops: `what` names what was missing */
export function defined<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Missing: ${what}`)
  return value
}

/** Exactly one row, or the test stops right there */
export function theOne<T>(rows: readonly T[], what: string): T {
  const [row] = rows
  if (rows.length !== 1 || row === undefined) {
    throw new Error(`${rows.length} records for ${what}, expected 1`)
  }
  return row
}
