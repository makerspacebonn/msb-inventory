import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type DiscordStore, syncDiscord } from "./discordJob"
import type {
  LendingPost,
  Message,
  PostedLending,
  ReturnPost,
} from "./discordPosts"
import type { DiscordChannel } from "./discordWebhook"
import { fromBonnInput } from "./lending"
import { log } from "./log"

const at = (bonn: string) => fromBonnInput(bonn) as Date
const BASE = "https://inventar.example.org"

type Lending = PostedLending & { returned: boolean }

let nextId = 1
const aLending = (overrides: Partial<Lending> = {}): Lending => {
  const id = nextId++
  return {
    id,
    item: { id: 100 + id, name: `Item ${id}`, imagePath: null },
    startedAt: at("2026-12-16T10:00"),
    dueAt: at("2026-12-20T18:00"),
    together: null,
    title: null,
    external: false,
    returned: false,
    ...overrides,
  }
}

/** Lendings and posts in memory, and a channel that records or is down */
function setUp(lendings: Lending[]) {
  let rows: (LendingPost | (ReturnPost & { content: string }))[] = []
  let postId = 1
  const lendingPosts = () =>
    rows.filter((row): row is LendingPost => "groupKey" in row)
  const store: DiscordStore = {
    away: async (now) =>
      lendings.filter((l) => !l.returned && l.startedAt <= now),
    ended: async (ids) =>
      lendings.filter((l) => l.returned && ids.includes(l.id)),
    lendingPosts: async () => lendingPosts(),
    returnPosts: async () =>
      rows.filter(
        (row): row is ReturnPost & { content: string } => "deleteAt" in row,
      ),
    addLendingPost: async (post) => {
      rows.push({ id: postId++, ...post })
    },
    changeLendingPost: async (id, change) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...change } : row))
    },
    addReturnPost: async (post, lendingPost) => {
      rows.push({ id: postId++, ...post })
      await store.changeLendingPost(lendingPost.id, lendingPost)
    },
    removePost: async (id) => {
      rows = rows.filter((row) => row.id !== id)
    },
  }
  const messages = new Map<string, Message>()
  let messageId = 1000
  const discord = { down: false }
  const failIfDown = () => {
    if (discord.down) throw new Error("Discord down")
  }
  const channel: DiscordChannel = {
    post: async (message) => {
      failIfDown()
      const id = String(messageId++)
      messages.set(id, message)
      return id
    },
    edit: async (id, message) => {
      failIfDown()
      if (!messages.has(id)) return false
      messages.set(id, message)
      return true
    },
    remove: async (id) => {
      failIfDown()
      messages.delete(id)
    },
  }
  const run = (now: string) =>
    syncDiscord({ store, channel, baseUrl: BASE, now: at(now) })
  const channelShows = () =>
    [...messages.values()].map(({ content }) => content)
  const photosShown = () => [...messages.values()].map(({ photos }) => photos)
  return { run, channelShows, photosShown, discord, rows: () => rows }
}

describe("syncDiscord", () => {
  beforeEach(() => {
    vi.spyOn(log, "error").mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it("posts a lending once", async () => {
    const lending = aLending()
    const { run, channelShows } = setUp([lending])
    expect(await run("2026-12-16T12:00")).toBe(1)
    expect(await run("2026-12-16T12:05")).toBe(0)
    expect(channelShows()).toEqual([
      expect.stringContaining(`[Item ${lending.id}]`),
    ])
  })

  it("uploads the item's photo with the lending, not with the return", async () => {
    const lending = aLending()
    lending.item.imagePath = "foto.jpg"
    const { run, photosShown } = setUp([lending])
    await run("2026-12-16T12:00")
    expect(photosShown()).toEqual([["foto.jpg"]])
    lending.returned = true
    await run("2026-12-16T13:00")
    expect(photosShown()).toEqual([[]])
  })

  it("posts an announced lending only once it has started", async () => {
    const { run, channelShows } = setUp([
      aLending({ startedAt: at("2026-12-18T09:00") }),
    ])
    await run("2026-12-17T12:00")
    expect(channelShows()).toEqual([])
    await run("2026-12-18T09:05")
    expect(channelShows()).toHaveLength(1)
  })

  it("replaces the post on return, and deletes that a week later", async () => {
    const lending = aLending()
    const { run, channelShows, rows } = setUp([lending])
    await run("2026-12-16T12:00")
    lending.returned = true
    await run("2026-12-17T12:00")
    expect(channelShows()).toEqual([
      expect.stringMatching(/^✅ \*\*Wieder da:\*\* \[Item \d+\]/),
    ])
    await run("2026-12-24T11:59")
    expect(channelShows()).toHaveLength(1)
    await run("2026-12-24T12:01")
    expect(channelShows()).toEqual([])
    expect(rows()).toEqual([])
  })

  it("keeps what is still away of items lent together", async () => {
    const together = crypto.randomUUID()
    const back = aLending({ together })
    const kept = aLending({ together })
    const { run, channelShows } = setUp([back, kept])
    await run("2026-12-16T12:00")
    back.returned = true
    await run("2026-12-16T13:00")
    const [post, returned] = channelShows()
    expect(post).toContain(`[Item ${kept.id}]`)
    expect(post).not.toContain(`[Item ${back.id}]`)
    expect(returned).toContain(`Wieder da:** [Item ${back.id}]`)
  })

  it("tries again what failed, without posting a return twice", async () => {
    const lending = aLending()
    const { run, channelShows, discord } = setUp([lending])
    discord.down = true
    expect(await run("2026-12-16T12:00")).toBe(0)
    discord.down = false
    await run("2026-12-16T12:05")
    lending.returned = true
    await run("2026-12-16T13:00")
    await run("2026-12-16T13:05")
    expect(channelShows()).toEqual([expect.stringContaining("Wieder da")])
  })
})
