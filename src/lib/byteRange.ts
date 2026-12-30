/** First and last byte to send, both included */
export type ByteRange = { start: number; end: number }

/**
 * The part of a file a `Range` header asks for; null for the whole file (no
 * header, or a form not supported here, which may be ignored), and
 * "unsatisfiable" for a part beyond its end. Safari plays no video from a
 * server that doesn't answer these
 */
export function byteRange(
  header: string | null,
  size: number,
): ByteRange | null | "unsatisfiable" {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/)
  if (!match) return null
  const [, from = "", to = ""] = match
  if (from === "" && to === "") return null
  // "-500": the last 500 bytes
  if (from === "") {
    const length = Math.min(Number(to), size)
    return length === 0
      ? "unsatisfiable"
      : { start: size - length, end: size - 1 }
  }
  const start = Number(from)
  const end = to === "" ? size - 1 : Math.min(Number(to), size - 1)
  if (to !== "" && Number(to) < start) return null
  return start >= size ? "unsatisfiable" : { start, end }
}
