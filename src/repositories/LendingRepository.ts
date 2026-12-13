import { and, asc, eq, getTableColumns, isNull } from "drizzle-orm"
import type { Item } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  ItemTable,
  type LendingSelect,
  LendingTable,
  LocationTable,
  UserTable,
} from "../drizzle/schema"
import type { Borrower } from "../lib/lending"

/** A lending of the current user, with the item it's about */
export type MyLending = Pick<LendingSelect, "id" | "startedAt" | "dueAt"> & {
  item: Item
}

const open = isNull(LendingTable.returnedAt)

/** Who has it, as lending admins see it (LEND-003) */
const borrowerColumns = { name: UserTable.name, email: UserTable.email }

/** An open lending as lending admins see it */
export type AnyLending = Pick<LendingSelect, "id" | "startedAt" | "dueAt"> & {
  item: Pick<Item, "id" | "name" | "imagePath">
  borrower: Borrower
}

/** Who has borrowed which item (LEND-001) */
export class LendingRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  /** The item's lending that hasn't ended, if any, with who has it */
  async openForItem(
    itemId: number,
  ): Promise<(LendingSelect & { borrower: Borrower }) | null> {
    const [lending] = await this.db
      .select({
        ...getTableColumns(LendingTable),
        borrower: borrowerColumns,
      })
      .from(LendingTable)
      .innerJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(and(eq(LendingTable.itemId, itemId), open))
    return lending ?? null
  }

  /** Every lending that hasn't ended, due first, so overdue ones lead */
  async allOpen(): Promise<AnyLending[]> {
    return this.db
      .select({
        id: LendingTable.id,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
        item: {
          id: ItemTable.id,
          name: ItemTable.name,
          imagePath: ItemTable.imagePath,
        },
        borrower: borrowerColumns,
      })
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .innerJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(open)
      .orderBy(asc(LendingTable.dueAt))
  }

  /** Moves the end of an open lending; false when there's none */
  async changeDue(lendingId: number, dueAt: Date): Promise<boolean> {
    const changed = await this.db
      .update(LendingTable)
      .set({ dueAt })
      .where(and(eq(LendingTable.id, lendingId), open))
      .returning({ id: LendingTable.id })
    return changed.length > 0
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
