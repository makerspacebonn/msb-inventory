// What a scanned label opens, from the search on a phone (UX-071): its QR
// code holds the address of an item page (…/i/<id>) or a location page
// (…/l/<id>). Any host, so labels printed under an older address still work

export type LabelTarget =
  | { kind: "item"; id: number }
  | { kind: "location"; id: number }

export function labelTarget(scanned: string): LabelTarget | null {
  let path: string
  try {
    path = new URL(scanned.trim()).pathname
  } catch {
    return null
  }
  const match = /^\/([il])\/(\d{1,9})\/?$/.exec(path)
  if (!match) return null
  const id = Number(match[2])
  return match[1] === "i" ? { kind: "item", id } : { kind: "location", id }
}
