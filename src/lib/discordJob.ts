// Brings the Discord channel in line with the lendings (LEND-012). It runs
// after each change of a lending and every few minutes, which also posts
// lendings whose announced start has come and tries again what failed.
// Storage and channel are passed in, so the job is tested with fakes

import {
  type DiscordStep,
  type LendingPost,
  type Message,
  type PostedLending,
  planDiscord,
  type ReturnPost,
  returnPostDeleteAt,
} from "./discordPosts"
import type { DiscordChannel } from "./discordWebhook"
import { log } from "./log"

export type DiscordStore = {
  /** The lendings under way at `now` */
  away: (now: Date) => Promise<PostedLending[]>
  /** Those of the given lendings that have been returned */
  ended: (lendingIds: number[]) => Promise<PostedLending[]>
  lendingPosts: () => Promise<LendingPost[]>
  returnPosts: () => Promise<ReturnPost[]>
  addLendingPost: (post: Omit<LendingPost, "id">) => Promise<void>
  changeLendingPost: (
    id: number,
    change: { lendingIds: number[]; content?: string; photos?: string[] },
  ) => Promise<void>
  /**
   * Notes a post saying things are back and what the lending post still
   * lists, together, so the return isn't posted twice
   */
  addReturnPost: (
    post: { messageId: string; content: string; deleteAt: Date },
    lendingPost: { id: number; lendingIds: number[] },
  ) => Promise<void>
  removePost: (id: number) => Promise<void>
}

export type DiscordRun = {
  store: DiscordStore
  channel: DiscordChannel
  baseUrl: string
  now: Date
}

/** The steps done; one that fails is logged and tried again next time */
export async function syncDiscord(run: DiscordRun): Promise<number> {
  const { store, baseUrl, now } = run
  const posts = await store.lendingPosts()
  const steps = planDiscord({
    away: await store.away(now),
    ended: await store.ended(posts.flatMap(({ lendingIds }) => lendingIds)),
    posts,
    returnPosts: await store.returnPosts(),
    baseUrl,
    now,
  })
  let done = 0
  for (const step of steps) {
    try {
      await carryOut(step, run)
      done++
    } catch (error) {
      log.error("Posting a lending to Discord failed", {
        error,
        step: step.kind,
      })
    }
  }
  return done
}

type Parts = { store: DiscordStore; channel: DiscordChannel }

async function carryOut(step: DiscordStep, run: DiscordRun): Promise<void> {
  const { store, channel, now } = run
  switch (step.kind) {
    case "post": {
      const { groupKey, lendingIds, content, photos } = step
      const messageId = await channel.post({ content, photos })
      await store.addLendingPost({
        messageId,
        groupKey,
        lendingIds,
        content,
        photos,
      })
      return
    }
    case "returned": {
      const messageId = await channel.post({
        content: step.content,
        photos: [],
      })
      await store.addReturnPost(
        { messageId, content: step.content, deleteAt: returnPostDeleteAt(now) },
        { id: step.post.id, lendingIds: step.remaining },
      )
      // What's left is brought in line now, or by the next run
      if (step.remainingMessage === null) await removePost(step.post, run)
      else await editPost(step.post, step.remaining, step.remainingMessage, run)
      return
    }
    case "edit":
      await editPost(step.post, step.lendingIds, step, run)
      return
    case "delete":
      await removePost({ id: step.postId, messageId: step.messageId }, run)
      return
    default:
      step satisfies never
  }
}

async function removePost(
  post: { id: number; messageId: string },
  { store, channel }: Parts,
): Promise<void> {
  await channel.remove(post.messageId)
  await store.removePost(post.id)
}

/** A post someone deleted in Discord is forgotten, and posted anew next time */
async function editPost(
  post: LendingPost,
  lendingIds: number[],
  { content, photos }: Message,
  { store, channel }: Parts,
): Promise<void> {
  if (await channel.edit(post.messageId, { content, photos })) {
    await store.changeLendingPost(post.id, { lendingIds, content, photos })
  } else {
    await store.removePost(post.id)
  }
}
