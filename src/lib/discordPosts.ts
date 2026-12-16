// What the Discord channel should show about lendings (LEND-012), as pure
// functions: one post per lending, or per items lent together, while they
// are away; when they come back the post goes (or shrinks) and a short
// post says so, which goes a week later. No names of people: whoever
// borrowed stays between them and the lending admins

import { formatMoment } from "./formatMoment"

/** How long a post saying things are back stays */
export const RETURN_POST_DAYS = 7

/** Discord refuses longer messages */
const MAX_LENGTH = 2000

/** Photos uploaded with one post, shown as a gallery */
const MAX_PHOTOS = 4

/** A lending as the channel sees it */
export type PostedLending = {
  id: number
  item: { id: number; name: string; imagePath: string | null }
  startedAt: Date
  dueAt: Date
  /** Items lent together share it (LEND-006) */
  together: string | null
  /** What items lent together are for (LEND-010) */
  title: string | null
  /** To someone without an account (LEND-005) */
  external: boolean
}

/** A post about lendings in the channel */
export type LendingPost = {
  id: number
  messageId: string
  groupKey: string
  lendingIds: number[]
  content: string
  /** The items' photos uploaded with it, as file names */
  photos: string[]
}

/** A post saying things are back, deleted after a while */
export type ReturnPost = { id: number; messageId: string; deleteAt: Date }

export type DiscordStep =
  | ({ kind: "post"; groupKey: string; lendingIds: number[] } & Message)
  | {
      kind: "returned"
      post: LendingPost
      /** The post saying they're back, without photos */
      content: string
      /** What the lending post still lists; none: it goes */
      remaining: number[]
      remainingMessage: Message | null
    }
  | ({ kind: "edit"; post: LendingPost; lendingIds: number[] } & Message)
  | { kind: "delete"; postId: number; messageId: string }

/** A post's text and the photos uploaded with it (item image file names) */
export type Message = { content: string; photos: string[] }

/** Lendings that belong in one post: those lent together, or one alone */
export const groupKeyOf = (lending: Pick<PostedLending, "id" | "together">) =>
  lending.together ? `together:${lending.together}` : `lending:${lending.id}`

/**
 * What to do so the channel matches the lendings: `away` are the lendings
 * under way now, `ended` those of posted ones that are back. A lending that
 * is gone altogether (its item deleted) leaves its post without a word
 */
export function planDiscord({
  away,
  ended,
  posts,
  returnPosts,
  baseUrl,
  now,
}: {
  away: PostedLending[]
  ended: PostedLending[]
  posts: LendingPost[]
  returnPosts: ReturnPost[]
  baseUrl: string
  now: Date
}): DiscordStep[] {
  const groups = groupedByPost(away)
  const endedById = new Map(ended.map((lending) => [lending.id, lending]))
  const steps: DiscordStep[] = []
  for (const post of posts) {
    const current = groups.get(post.groupKey) ?? []
    groups.delete(post.groupKey)
    const ids = current.map(({ id }) => id)
    const message = current.length > 0 ? lendingMessage(current, baseUrl) : null
    const back = post.lendingIds.flatMap((id) => endedById.get(id) ?? [])
    if (back.length > 0) {
      steps.push({
        kind: "returned",
        post,
        content: returnText(back, baseUrl),
        remaining: ids,
        remainingMessage: message,
      })
    } else if (message === null) {
      steps.push({ kind: "delete", postId: post.id, messageId: post.messageId })
    } else if (
      message.content !== post.content ||
      !sameList(message.photos, post.photos) ||
      !sameIds(ids, post.lendingIds)
    ) {
      steps.push({ kind: "edit", post, lendingIds: ids, ...message })
    }
  }
  for (const [groupKey, lendings] of groups) {
    steps.push({
      kind: "post",
      groupKey,
      lendingIds: lendings.map(({ id }) => id),
      ...lendingMessage(lendings, baseUrl),
    })
  }
  for (const post of returnPosts) {
    if (post.deleteAt <= now) {
      steps.push({ kind: "delete", postId: post.id, messageId: post.messageId })
    }
  }
  return steps
}

function groupedByPost(
  lendings: PostedLending[],
): Map<string, PostedLending[]> {
  const groups = new Map<string, PostedLending[]>()
  for (const lending of lendings) {
    const key = groupKeyOf(lending)
    groups.set(key, [...(groups.get(key) ?? []), lending])
  }
  return groups
}

/** When a post saying things are back goes */
export const returnPostDeleteAt = (now: Date) =>
  new Date(now.getTime() + RETURN_POST_DAYS * 24 * 60 * 60 * 1000)

const sameIds = (a: number[], b: number[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index])

/** The post about lendings: its text, and the first items' photos */
export function lendingMessage(
  lendings: PostedLending[],
  baseUrl: string,
): Message {
  return {
    content: lendingText(lendings, baseUrl),
    photos: lendings
      .flatMap(({ item }) => (item.imagePath ? [item.imagePath] : []))
      .slice(0, MAX_PHOTOS),
  }
}

/**
 * "📦 Ausgeliehen vom … bis …" with a link to each item; for several the
 * earliest start, the latest end and what they're for
 */
export function lendingText(
  lendings: PostedLending[],
  baseUrl: string,
): string {
  const start = new Date(
    Math.min(...lendings.map((l) => l.startedAt.getTime())),
  )
  const due = new Date(Math.max(...lendings.map((l) => l.dueAt.getTime())))
  const title = lendings.find((lending) => lending.title)?.title
  const heading = [
    "📦 **Ausgeliehen",
    title ? ` für „${escapeMarkdown(title)}“` : "",
    lendings.some((lending) => lending.external) ? " an Externe" : "",
    `** vom ${formatDay(start)} bis ${formatMoment(due)} Uhr`,
  ].join("")
  const links = lendings.map((lending) => itemLink(lending, baseUrl))
  return lendings.length === 1
    ? `${heading}\n${links[0]}`
    : withList(heading, links)
}

/** "✅ Wieder da:" with a link to each item */
export function returnText(lendings: PostedLending[], baseUrl: string): string {
  const links = lendings.map((lending) => itemLink(lending, baseUrl))
  return links.length === 1
    ? `✅ **Wieder da:** ${links[0]}`
    : withList("✅ **Wieder da:**", links)
}

/** A heading and a list, cut short to fit into one message */
function withList(heading: string, lines: string[]): string {
  const text = [heading, ...lines.map((line) => `- ${line}`)]
  for (let shown = lines.length; shown > 0; shown--) {
    const more = lines.length - shown
    const candidate = [
      ...text.slice(0, shown + 1),
      ...(more > 0 ? [`… und ${more} weitere`] : []),
    ].join("\n")
    if (candidate.length <= MAX_LENGTH) return candidate
  }
  return `${heading}\n${lines.length} Items`
}

/** A link without a preview, so a list doesn't fill the channel */
const itemLink = (lending: PostedLending, baseUrl: string) =>
  `[${escapeMarkdown(lending.item.name)}](<${baseUrl}/i/${lending.item.id}>)`

/** "16.12.2026" in Bonn */
const formatDay = (moment: Date) => formatMoment(moment).split(",")[0]

/** Shows Discord's markdown characters as they are */
export const escapeMarkdown = (text: string) =>
  text.replace(/[\\`*_~|[\]<>]/g, "\\$&")
