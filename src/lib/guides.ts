/**
 * The how-to videos (UX-085). Each has three files in `guides/`: the video,
 * its preview picture and the subtitles. A new one also needs its line in the
 * Dockerfile, where every guide is a layer of its own
 */
export const GUIDES = [
  {
    id: "einstellen",
    title: "Etwas einstellen",
    summary: "Mit Foto und KI eintragen, und einen neuen Ort anlegen.",
    seconds: 73,
  },
  {
    id: "nachbestellen",
    title: "Etwas nachbestellen",
    summary: "Melden, was leer ist, und die Einkaufsliste nutzen.",
    seconds: 46,
  },
  {
    id: "ausleihen",
    title: "Etwas ausleihen",
    summary: "Finden, ausleihen und wieder zurückbringen.",
    seconds: 49,
  },
] as const

export type Guide = (typeof GUIDES)[number]
export type GuideId = Guide["id"]

export const GUIDE_IDS = GUIDES.map(({ id }) => id)

/**
 * The cookie with the guides that no longer show on the home page of this
 * device: watched ones, and all there were when the section was hidden. A
 * guide added later shows up again. A cookie, so the server leaves them out
 */
export const GUIDES_SEEN_COOKIE = "msb-guides-seen"

const SEPARATOR = "."

function seenIds(cookie: string | undefined): GuideId[] {
  const seen = (cookie ?? "").split(SEPARATOR)
  return GUIDE_IDS.filter((id) => seen.includes(id))
}

/** The guides this device has neither watched nor hidden */
export function unseenGuides(cookie: string | undefined): Guide[] {
  const seen = seenIds(cookie)
  return GUIDES.filter(({ id }) => !seen.includes(id))
}

/** The cookie's new value once these guides are seen too */
export function withSeen(cookie: string | undefined, ids: GuideId[]): string {
  const seen = [...seenIds(cookie), ...ids]
  return GUIDE_IDS.filter((id) => seen.includes(id)).join(SEPARATOR)
}

/** Watched, even if the closing card was skipped */
export function isWatched(currentTime: number, duration: number): boolean {
  return duration > 0 && currentTime / duration >= 0.9
}

/** 73 as "1:13" */
export function playingTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

const FILE_TYPES = {
  mp4: "video/mp4",
  jpg: "image/jpeg",
  vtt: "text/vtt; charset=utf-8",
} as const
type FileKind = keyof typeof FILE_TYPES

export const guideFile = (id: GuideId, kind: FileKind) =>
  `/guides/${id}.${kind}`

/** The type of a guide's file by its name, or null for any other name */
export function guideFileType(name: string): string | null {
  const [id, kind, ...rest] = name.split(".")
  if (rest.length > 0 || !GUIDE_IDS.some((known) => known === id)) return null
  return kind && Object.hasOwn(FILE_TYPES, kind)
    ? FILE_TYPES[kind as FileKind]
    : null
}
