import { describe, expect, it } from "vitest"
import {
  escapeMarkdown,
  groupKeyOf,
  type LendingPost,
  lendingMessage,
  lendingText,
  type PostedLending,
  planDiscord,
  returnText,
} from "./discordPosts"
import { fromBonnInput } from "./lending"

const at = (bonn: string) => fromBonnInput(bonn) as Date
const BASE = "https://inventar.example.org"
const NOW = at("2026-12-16T12:00")

let nextId = 1
const aLending = (overrides: Partial<PostedLending> = {}): PostedLending => {
  const id = nextId++
  return {
    id,
    item: { id: 100 + id, name: `Item ${id}`, imagePath: null },
    startedAt: at("2026-12-16T10:00"),
    dueAt: at("2026-12-20T18:00"),
    together: null,
    title: null,
    external: false,
    ...overrides,
  }
}

const aPost = (lendings: PostedLending[], content?: string): LendingPost => ({
  id: nextId++,
  messageId: `${nextId}000`,
  groupKey: groupKeyOf(lendings[0] as PostedLending),
  lendingIds: lendings.map(({ id }) => id),
  ...lendingMessage(lendings, BASE),
  ...(content ? { content } : {}),
})

const plan = (parts: Partial<Parameters<typeof planDiscord>[0]>) =>
  planDiscord({
    away: [],
    ended: [],
    posts: [],
    returnPosts: [],
    baseUrl: BASE,
    now: NOW,
    ...parts,
  })

describe("lendingText", () => {
  it("names the item with a link and the period, never who has it", () => {
    const lending = aLending({
      item: { id: 7, name: "Multimeter", imagePath: null },
    })
    expect(lendingText([lending], BASE)).toBe(
      "📦 **Ausgeliehen** vom 16.12.2026 bis 20.12.2026, 18:00 Uhr\n[Multimeter](<https://inventar.example.org/i/7>)",
    )
  })

  it("lists items lent together with what they're for and the latest end", () => {
    const together = crypto.randomUUID()
    const text = lendingText(
      [
        aLending({
          together,
          title: "Sommerfest",
          item: { id: 1, name: "A", imagePath: null },
        }),
        aLending({
          together,
          title: "Sommerfest",
          item: { id: 2, name: "B", imagePath: null },
          dueAt: at("2026-12-22T10:00"),
        }),
      ],
      BASE,
    )
    expect(text).toBe(
      "📦 **Ausgeliehen für „Sommerfest“** vom 16.12.2026 bis 22.12.2026, 10:00 Uhr\n- [A](<https://inventar.example.org/i/1>)\n- [B](<https://inventar.example.org/i/2>)",
    )
  })

  it("says when it went to someone outside, without their name", () => {
    expect(lendingText([aLending({ external: true })], BASE)).toContain(
      "**Ausgeliehen an Externe**",
    )
  })

  it("stays within Discord's 2000 characters", () => {
    const together = crypto.randomUUID()
    const many = Array.from({ length: 100 }, () =>
      aLending({
        together,
        item: { id: 1, name: "x".repeat(40), imagePath: null },
      }),
    )
    const text = lendingText(many, BASE)
    expect(text.length).toBeLessThanOrEqual(2000)
    expect(text).toMatch(/… und \d+ weitere$/)
  })
})

describe("lendingMessage", () => {
  it("uploads the photos of the first four items that have one", () => {
    const together = crypto.randomUUID()
    const withPhoto = (id: number) =>
      aLending({
        together,
        item: { id, name: `Item ${id}`, imagePath: `photo-${id}.jpg` },
      })
    const lendings = [
      withPhoto(1),
      aLending({ together }),
      withPhoto(2),
      withPhoto(3),
      withPhoto(4),
      withPhoto(5),
    ]
    expect(lendingMessage(lendings, BASE).photos).toEqual([
      "photo-1.jpg",
      "photo-2.jpg",
      "photo-3.jpg",
      "photo-4.jpg",
    ])
  })
})

describe("returnText", () => {
  it("says the items are back", () => {
    expect(
      returnText(
        [aLending({ item: { id: 7, name: "Lötkolben", imagePath: null } })],
        BASE,
      ),
    ).toBe("✅ **Wieder da:** [Lötkolben](<https://inventar.example.org/i/7>)")
  })
})

describe("escapeMarkdown", () => {
  it("shows names as they are, links and formatting included", () => {
    expect(escapeMarkdown("Kabel [3m] *neu*")).toBe("Kabel \\[3m\\] \\*neu\\*")
  })
})

describe("planDiscord", () => {
  it("posts a lending that has no post yet", () => {
    const lending = aLending()
    expect(plan({ away: [lending] })).toEqual([
      {
        kind: "post",
        groupKey: `lending:${lending.id}`,
        lendingIds: [lending.id],
        ...lendingMessage([lending], BASE),
      },
    ])
  })

  it("posts items lent together once", () => {
    const together = crypto.randomUUID()
    const lendings = [aLending({ together }), aLending({ together })]
    const steps = plan({ away: lendings })
    expect(steps).toHaveLength(1)
    expect(steps[0]).toMatchObject({
      kind: "post",
      groupKey: `together:${together}`,
      lendingIds: lendings.map(({ id }) => id),
    })
  })

  it("leaves a post as it is while nothing changed", () => {
    const lending = aLending()
    expect(plan({ away: [lending], posts: [aPost([lending])] })).toEqual([])
  })

  it("changes the post when the end moved", () => {
    const lending = aLending()
    const post = aPost([lending])
    const later = { ...lending, dueAt: at("2026-12-23T18:00") }
    expect(plan({ away: [later], posts: [post] })).toEqual([
      {
        kind: "edit",
        post,
        lendingIds: [lending.id],
        ...lendingMessage([later], BASE),
      },
    ])
  })

  it("changes the post when an item got a photo", () => {
    const lending = aLending()
    const post = aPost([lending])
    const photographed = {
      ...lending,
      item: { ...lending.item, imagePath: "neu.jpg" },
    }
    expect(plan({ away: [photographed], posts: [post] })).toEqual([
      {
        kind: "edit",
        post,
        lendingIds: [lending.id],
        ...lendingMessage([photographed], BASE),
      },
    ])
  })

  it("on a return says it's back and takes the post away", () => {
    const lending = aLending()
    const post = aPost([lending])
    expect(plan({ ended: [lending], posts: [post] })).toEqual([
      {
        kind: "returned",
        post,
        content: returnText([lending], BASE),
        remaining: [],
        remainingMessage: null,
      },
    ])
  })

  it("on a partial return leaves the rest in the post", () => {
    const together = crypto.randomUUID()
    const back = aLending({ together })
    const kept = aLending({ together })
    const post = aPost([back, kept])
    expect(plan({ away: [kept], ended: [back], posts: [post] })).toEqual([
      {
        kind: "returned",
        post,
        content: returnText([back], BASE),
        remaining: [kept.id],
        remainingMessage: lendingMessage([kept], BASE),
      },
    ])
  })

  it("deletes the post of a lending that's gone, without a return post", () => {
    const post = aPost([aLending()])
    expect(plan({ posts: [post] })).toEqual([
      { kind: "delete", postId: post.id, messageId: post.messageId },
    ])
  })

  it("deletes a return post once its week is over", () => {
    const returnPosts = [
      { id: 1, messageId: "11", deleteAt: at("2026-12-16T11:59") },
      { id: 2, messageId: "22", deleteAt: at("2026-12-16T12:01") },
    ]
    expect(plan({ returnPosts })).toEqual([
      { kind: "delete", postId: 1, messageId: "11" },
    ])
  })
})
