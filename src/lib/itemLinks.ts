import type { ItemLink } from "@/src/app/types"

// The links of an item (UX-059): what kind each one is and where it leads

export const LINK_KINDS = [
  "manual",
  "product",
  "datasheet",
  "video",
  "shop",
  "other",
] as const

export type LinkKind = (typeof LINK_KINDS)[number]

export const LINK_KIND_LABEL: Record<LinkKind, string> = {
  manual: "Anleitung",
  product: "Herstellerseite",
  datasheet: "Datenblatt",
  video: "Video",
  shop: "Bezugsquelle",
  other: "Weiterer Link",
}

const isLinkKind = (type: string): type is LinkKind =>
  (LINK_KINDS as readonly string[]).includes(type)

/** Words in a link's name that say its kind, for links saved before UX-059 */
const NAMED: [RegExp, LinkKind][] = [
  [/anleitung|manual|handbuch|wiki|doku/i, "manual"],
  [/datenblatt|datasheet|spezifikation/i, "datasheet"],
  [/video|youtube|tutorial/i, "video"],
  [/shop|kaufen|bezug|händler|amazon/i, "shop"],
  [/hersteller|produkt|website|homepage|webseite/i, "product"],
]

const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/i

/**
 * The kind of a link: the one it was saved with, or for older links the one
 * its name or address suggests
 */
export function linkKind(
  link: Pick<ItemLink, "type" | "name" | "url">,
): LinkKind {
  if (isLinkKind(link.type)) return link.type
  const host = linkHost(link.url)
  if (host && VIDEO_HOSTS.test(host)) return "video"
  return NAMED.find(([words]) => words.test(link.name))?.[1] ?? "other"
}

/** Where a link leads, "makita.de"; null for what isn't a web address */
export function linkHost(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url)
    if (protocol !== "http:" && protocol !== "https:") return null
    return hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

/** The name a link shows: its own, or else its kind */
export function linkLabel(
  link: Pick<ItemLink, "type" | "name" | "url">,
): string {
  return link.name.trim() || LINK_KIND_LABEL[linkKind(link)]
}

/**
 * What a link's row says under its name: its kind, unless the name is
 * already the kind, and where it leads ("Anleitung · makita.de")
 */
export function linkSubtitle(
  link: Pick<ItemLink, "type" | "name" | "url">,
): string {
  const kind = LINK_KIND_LABEL[linkKind(link)]
  const where = linkHost(link.url) ?? link.url
  return linkLabel(link) === kind ? where : `${kind} · ${where}`
}

/**
 * A web address as typed, made complete: "makita.de/x" becomes
 * "https://makita.de/x"; anything else stays as it is
 */
export function completeWebAddress(typed: string): string {
  const url = typed.trim()
  if (url === "" || /^[a-z][a-z0-9+.-]*:/i.test(url)) return url
  return `https://${url}`
}

/** Whether an address can be opened as a web page */
export function isWebAddress(url: string): boolean {
  const host = linkHost(url)
  return host?.includes(".") ?? false
}
