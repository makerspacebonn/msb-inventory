import { and, asc, eq, getTableColumns, isNull } from "drizzle-orm"
import type { Item } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  ItemTable,
  type LendingSelect,
  LendingTable,
  LocationTable,
} from "../drizzle/schema"

/** A lending of the current user, with the item it's about */
export type MyLending = Pick<LendingSelect, "id" | "startedAt" | "dueAt"> & {
  item: Item
}

const open = isNull(LendingTable.returnedAt)

/** Who has borrowed which item (LEND-001) */
export class LendingRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  /** The item's lending that hasn't ended, if any */
  async openForItem(itemId: number): Promise<LendingSelect | null> {
    const [lending] = await this.db
      .select()
      .from(LendingTable)
      .where(and(eq(LendingTable.itemId, itemId), open))
    return lending ?? null
  }

  /**
   * Records that a user borrows an item until `dueAt`; null when someone
   * has it already (one open lending per item, kept by a unique index)
   */
  async lend(fields: {
    itemId: number
    userId: string
    dueAt: Date
  }): Promise<LendingSelect | null> {
    const [lending] = await this.db
      .insert(LendingTable)
      .values(fields)
      .onConflictDoNothing()
      .returning()
    return lending ?? null
  }

  /** Ends the user's lending of an item; false when they don't have it */
  async giveBack(itemId: number, userId: string, now: Date): Promise<boolean> {
    const ended = await this.db
      .update(LendingTable)
      .set({ returnedAt: now })
      .where(
        and(
          eq(LendingTable.itemId, itemId),
          eq(LendingTable.userId, userId),
          open,
        ),
      )
      .returning({ id: LendingTable.id })
    return ended.length > 0
  }

  /** What a user has borrowed and not brought back, due first */
  async openForUser(userId: string): Promise<MyLending[]> {
    const rows = await this.db
      .select({
        id: LendingTable.id,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
        item: {
          ...getTableColumns(ItemTable),
          locationName: LocationTable.name,
        },
      })
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
      .where(and(eq(LendingTable.userId, userId), open))
      .orderBy(asc(LendingTable.dueAt))
    return rows
  }
}
