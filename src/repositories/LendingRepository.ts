import { and, asc, eq, getTableColumns, gt, isNull, lte, ne } from "drizzle-orm"
import type { Item } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  ItemTable,
  type LendingSelect,
  LendingTable,
  LocationTable,
  UserTable,
} from "../drizzle/schema"
import { type Booking, type Borrower, overlaps } from "../lib/lending"

/** A lending as the item page shows it, with who has it */
export type ItemLendingRow = LendingSelect & { borrower: Borrower }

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

  /**
   * The item's lendings that haven't ended, earliest first, with who has
   * them: the one under way (an overdue one first), then those announced
   */
  async openForItem(itemId: number): Promise<ItemLendingRow[]> {
    return this.db
      .select({
        ...getTableColumns(LendingTable),
        borrower: borrowerColumns,
      })
      .from(LendingTable)
      .innerJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(and(eq(LendingTable.itemId, itemId), open))
      .orderBy(asc(LendingTable.startedAt))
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

  /**
   * Moves the end of an open lending; "gone" when there's none, "taken"
   * when the new end reaches into another lending of the item
   */
  async changeDue(
    lendingId: number,
    dueAt: Date,
    now: Date,
  ): Promise<"changed" | "gone" | "taken"> {
    return this.db.transaction(async (tx) => {
      const [lending] = await tx
        .select()
        .from(LendingTable)
        .where(and(eq(LendingTable.id, lendingId), open))
      if (!lending) return "gone"
      const others = await lockBookings(tx, lending.itemId, lendingId)
      if (overlaps(others, { startAt: lending.startedAt, dueAt }, now)) {
        return "taken"
      }
      await tx
        .update(LendingTable)
        .set({ dueAt })
        .where(eq(LendingTable.id, lendingId))
      return "changed"
    })
  }

  /**
   * Records that a user borrows an item from a start (now or later) until
   * `dueAt`; null when that meets another lending of the item (LEND-004)
   */
  async lend(
    fields: { itemId: number; userId: string; startAt: Date; dueAt: Date },
    now: Date,
  ): Promise<LendingSelect | null> {
    return this.db.transaction(async (tx) => {
      const bookings = await lockBookings(tx, fields.itemId)
      if (overlaps(bookings, fields, now)) return null
      const [lending] = await tx
        .insert(LendingTable)
        .values({
          itemId: fields.itemId,
          userId: fields.userId,
          startedAt: fields.startAt,
          dueAt: fields.dueAt,
        })
        .returning()
      return lending
    })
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
          lte(LendingTable.startedAt, now),
          open,
        ),
      )
      .returning({ id: LendingTable.id })
    return ended.length > 0
  }

  /**
   * Calls off an announced lending before it starts: the borrower's own,
   * or any for a lending admin (userId null); false when there's none
   */
  async cancel(
    lendingId: number,
    userId: string | null,
    now: Date,
  ): Promise<boolean> {
    const gone = await this.db
      .delete(LendingTable)
      .where(
        and(
          eq(LendingTable.id, lendingId),
          userId === null ? undefined : eq(LendingTable.userId, userId),
          gt(LendingTable.startedAt, now),
          open,
        ),
      )
      .returning({ id: LendingTable.id })
    return gone.length > 0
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

/**
 * The open lendings of an item, with the item locked until the transaction
 * ends, so two lendings can't both be judged free (LEND-004)
 */
async function lockBookings(
  tx: Database,
  itemId: number,
  except?: number,
): Promise<Booking[]> {
  await tx
    .select({ id: ItemTable.id })
    .from(ItemTable)
    .where(eq(ItemTable.id, itemId))
    .for("update")
  return tx
    .select({ startedAt: LendingTable.startedAt, dueAt: LendingTable.dueAt })
    .from(LendingTable)
    .where(
      and(
        eq(LendingTable.itemId, itemId),
        open,
        except === undefined ? undefined : ne(LendingTable.id, except),
      ),
    )
}
