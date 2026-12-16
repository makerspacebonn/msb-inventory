import { and, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import {
  DiscordPostTable,
  DiscordWebhookTable,
  ItemTable,
  LendingTable,
} from "../drizzle/schema"
import type { DiscordStore } from "../lib/discordJob"
import type {
  LendingPost,
  PostedLending,
  ReturnPost,
} from "../lib/discordPosts"

const WEBHOOK_ID = 1

const lendingColumns = {
  id: LendingTable.id,
  item: {
    id: ItemTable.id,
    name: ItemTable.name,
    imagePath: ItemTable.imagePath,
  },
  startedAt: LendingTable.startedAt,
  dueAt: LendingTable.dueAt,
  together: LendingTable.together,
  title: LendingTable.title,
  externalName: LendingTable.externalName,
}

/** The webhook and what is posted to the Discord channel (LEND-012) */
export class DiscordRepository implements DiscordStore {
  constructor(private readonly db: Database = defaultDb) {}

  async webhookUrl(): Promise<string | null> {
    const [row] = await this.db
      .select({ url: DiscordWebhookTable.url })
      .from(DiscordWebhookTable)
    return row?.url ?? null
  }

  /**
   * Sets the webhook. Posts made through another one can't be changed any
   * more, so they are forgotten
   */
  async setWebhookUrl(url: string, now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [before] = await tx
        .select({ url: DiscordWebhookTable.url })
        .from(DiscordWebhookTable)
      if (before?.url !== url) await tx.delete(DiscordPostTable)
      await tx
        .insert(DiscordWebhookTable)
        .values({ id: WEBHOOK_ID, url, updatedAt: now })
        .onConflictDoUpdate({
          target: DiscordWebhookTable.id,
          set: { url, updatedAt: now },
        })
    })
  }

  /** Stops posting; what was posted stays in the channel */
  async removeWebhookUrl(): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(DiscordWebhookTable)
      await tx.delete(DiscordPostTable)
    })
  }

  async away(now: Date): Promise<PostedLending[]> {
    return this.lendings(
      and(isNull(LendingTable.returnedAt), lte(LendingTable.startedAt, now)),
    )
  }

  async ended(lendingIds: number[]): Promise<PostedLending[]> {
    if (lendingIds.length === 0) return []
    return this.lendings(
      and(
        inArray(LendingTable.id, lendingIds),
        isNotNull(LendingTable.returnedAt),
      ),
    )
  }

  private async lendings(
    where: ReturnType<typeof and>,
  ): Promise<PostedLending[]> {
    const rows = await this.db
      .select(lendingColumns)
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .where(where)
      .orderBy(LendingTable.id)
    return rows.map(({ externalName, ...lending }) => ({
      ...lending,
      external: externalName !== null,
    }))
  }

  async lendingPosts(): Promise<LendingPost[]> {
    const rows = await this.db
      .select({
        id: DiscordPostTable.id,
        messageId: DiscordPostTable.messageId,
        groupKey: DiscordPostTable.groupKey,
        lendingIds: DiscordPostTable.lendingIds,
        content: DiscordPostTable.content,
        photos: DiscordPostTable.photos,
      })
      .from(DiscordPostTable)
      .where(eq(DiscordPostTable.kind, "lending"))
    return rows.flatMap(({ groupKey, ...post }) =>
      groupKey === null ? [] : [{ ...post, groupKey }],
    )
  }

  async returnPosts(): Promise<ReturnPost[]> {
    const rows = await this.db
      .select({
        id: DiscordPostTable.id,
        messageId: DiscordPostTable.messageId,
        deleteAt: DiscordPostTable.deleteAt,
      })
      .from(DiscordPostTable)
      .where(eq(DiscordPostTable.kind, "return"))
    return rows.flatMap(({ deleteAt, ...post }) =>
      deleteAt === null ? [] : [{ ...post, deleteAt }],
    )
  }

  async addLendingPost(post: Omit<LendingPost, "id">): Promise<void> {
    await this.db.insert(DiscordPostTable).values({ ...post, kind: "lending" })
  }

  async changeLendingPost(
    id: number,
    change: { lendingIds: number[]; content?: string; photos?: string[] },
  ): Promise<void> {
    await this.db
      .update(DiscordPostTable)
      .set(change)
      .where(eq(DiscordPostTable.id, id))
  }

  async addReturnPost(
    post: { messageId: string; content: string; deleteAt: Date },
    lendingPost: { id: number; lendingIds: number[] },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(DiscordPostTable).values({ ...post, kind: "return" })
      await tx
        .update(DiscordPostTable)
        .set({ lendingIds: lendingPost.lendingIds })
        .where(eq(DiscordPostTable.id, lendingPost.id))
    })
  }

  async removePost(id: number): Promise<void> {
    await this.db.delete(DiscordPostTable).where(eq(DiscordPostTable.id, id))
  }
}
