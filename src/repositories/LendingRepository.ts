import {
  and,
  asc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  type SQL,
} from "drizzle-orm"
import type { Item } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  ItemTable,
  type LendingSelect,
  LendingTable,
  LocationTable,
  UserTable,
} from "../drizzle/schema"
import {
  type Booking,
  type Borrower,
  borrowerOf,
  overlaps,
} from "../lib/lending"

/** A lending as the item page shows it, with who has it */
export type ItemLendingRow = LendingSelect & { borrower: Borrower }

/** A lending of the current user, with the item it's about */
export type MyLending = Pick<
  LendingSelect,
  "id" | "startedAt" | "dueAt" | "together" | "title"
> & {
  item: Item
}

const open = isNull(LendingTable.returnedAt)

/** How moving the end of lendings went */
export type DueChange =
  | { kind: "changed" }
  | { kind: "gone" }
  | { kind: "taken"; itemIds: number[] }

/** One borrower's lendings, or anyone's (null) for a lending admin */
const ofBorrower = (userId: string | null) =>
  userId === null ? undefined : eq(LendingTable.userId, userId)

/** Who has it, as lending admins see it (LEND-003, LEND-005) */
const borrowerColumns = {
  userName: UserTable.name,
  userEmail: UserTable.email,
  externalName: LendingTable.externalName,
  externalContact: LendingTable.externalContact,
}

/** An open lending as lending admins see it */
export type AnyLending = Pick<
  LendingSelect,
  "id" | "startedAt" | "dueAt" | "together" | "title"
> & {
  item: Pick<Item, "id" | "name" | "imagePath">
  borrower: Borrower
}

/**
 * Who a new lending is for: the member borrowing, or an external party a
 * lending admin records it for (LEND-005)
 */
export type LendTo =
  | { kind: "member"; userId: string }
  | { kind: "external"; name: string; contact: string; recordedBy: string }

function lendToColumns(to: LendTo) {
  switch (to.kind) {
    case "member":
      return { userId: to.userId }
    case "external":
      return {
        externalName: to.name,
        externalContact: to.contact,
        recordedBy: to.recordedBy,
      }
    default:
      return to satisfies never
  }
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
    const rows = await this.db
      .select({
        lending: getTableColumns(LendingTable),
        borrower: borrowerColumns,
      })
      .from(LendingTable)
      .leftJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(and(eq(LendingTable.itemId, itemId), open))
      .orderBy(asc(LendingTable.startedAt))
    return rows.map(({ lending, borrower }) => ({
      ...lending,
      borrower: borrowerOf(borrower),
    }))
  }

  /** Every lending that hasn't ended, also those announced (LEND-004) */
  async allOpen(): Promise<AnyLending[]> {
    const rows = await this.db
      .select({
        id: LendingTable.id,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
        together: LendingTable.together,
        title: LendingTable.title,
        item: {
          id: ItemTable.id,
          name: ItemTable.name,
          imagePath: ItemTable.imagePath,
        },
        borrower: borrowerColumns,
      })
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .leftJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(open)
    return rows.map((row) => ({ ...row, borrower: borrowerOf(row.borrower) }))
  }

  /**
   * Moves the end of an open lending; "gone" when there's none, "taken"
   * when the new end reaches into another lending of the item
   */
  changeDue(lendingId: number, dueAt: Date, now: Date): Promise<DueChange> {
    return this.moveDue(eq(LendingTable.id, lendingId), dueAt, now)
  }

  /**
   * Moves the end of everything lent together (LEND-009): all or none, so
   * "taken" names the items whose new end reaches into another lending
   */
  changeDueTogether(
    together: string,
    dueAt: Date,
    now: Date,
  ): Promise<DueChange> {
    return this.moveDue(eq(LendingTable.together, together), dueAt, now)
  }

  private moveDue(which: SQL, dueAt: Date, now: Date): Promise<DueChange> {
    return this.db.transaction(async (tx) => {
      // In item order, like lend(), so two changes can't wait for each other
      const lendings = await tx
        .select({
          id: LendingTable.id,
          itemId: LendingTable.itemId,
          startedAt: LendingTable.startedAt,
        })
        .from(LendingTable)
        .where(and(which, open))
        .orderBy(asc(LendingTable.itemId))
      if (lendings.length === 0) return { kind: "gone" }
      const taken: number[] = []
      for (const { id, itemId, startedAt } of lendings) {
        const others = await lockBookings(tx, itemId, id)
        if (overlaps(others, { startAt: startedAt, dueAt }, now)) {
          taken.push(itemId)
        }
      }
      if (taken.length > 0) return { kind: "taken", itemIds: taken }
      await tx
        .update(LendingTable)
        .set({ dueAt })
        .where(
          inArray(
            LendingTable.id,
            lendings.map(({ id }) => id),
          ),
        )
      return { kind: "changed" }
    })
  }

  /**
   * Records that items are borrowed together from a start (now or later)
   * until `dueAt` (LEND-004, LEND-006): all of them, or none when one of
   * them is taken then; the ids of those that are
   */
  async lend(
    fields: {
      itemIds: number[]
      borrower: LendTo
      startAt: Date
      dueAt: Date
      /** What several are for (LEND-010) */
      title: string | null
    },
    now: Date,
  ): Promise<{ ok: true } | { ok: false; taken: number[] }> {
    return this.db.transaction(async (tx) => {
      // Locked in the same order everywhere, so two lendings can't wait
      // for each other
      const itemIds = [...new Set(fields.itemIds)].sort((a, b) => a - b)
      const taken: number[] = []
      for (const itemId of itemIds) {
        const bookings = await lockBookings(tx, itemId)
        if (overlaps(bookings, fields, now)) taken.push(itemId)
      }
      if (taken.length > 0) return { ok: false, taken }
      const several = itemIds.length > 1
      const together = several ? crypto.randomUUID() : null
      await tx.insert(LendingTable).values(
        itemIds.map((itemId) => ({
          itemId,
          ...lendToColumns(fields.borrower),
          startedAt: fields.startAt,
          dueAt: fields.dueAt,
          together,
          title: several ? fields.title : null,
        })),
      )
      return { ok: true }
    })
  }

  /** The open lendings of items, by item, to choose a free time (LEND-006) */
  async bookingsFor(itemIds: number[]): Promise<Map<number, Booking[]>> {
    const byItem = new Map<number, Booking[]>(itemIds.map((id) => [id, []]))
    if (itemIds.length === 0) return byItem
    const rows = await this.db
      .select({
        itemId: LendingTable.itemId,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
      })
      .from(LendingTable)
      .where(and(inArray(LendingTable.itemId, itemIds), open))
    for (const { itemId, ...booking } of rows) byItem.get(itemId)?.push(booking)
    return byItem
  }

  /**
   * Ends a lending under way, whoever has it: a lending admin takes an item
   * back, e.g. from an external party (LEND-005); false when there's none
   */
  async end(lendingId: number, now: Date): Promise<boolean> {
    return (await this.endUnderWay(eq(LendingTable.id, lendingId), now)) > 0
  }

  /** Ends the user's lending of an item; false when they don't have it */
  async giveBack(itemId: number, userId: string, now: Date): Promise<boolean> {
    const mine = and(eq(LendingTable.itemId, itemId), ofBorrower(userId))
    return (await this.endUnderWay(mine, now)) > 0
  }

  /**
   * Ends the lendings of these items under way, e.g. scanned at the shelf
   * (LEND-011): the user's own, others' stay; or any for a lending admin
   * (userId null). How many
   */
  giveBackItems(
    itemIds: number[],
    userId: string | null,
    now: Date,
  ): Promise<number> {
    const mine = and(inArray(LendingTable.itemId, itemIds), ofBorrower(userId))
    return this.endUnderWay(mine, now)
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
    const which = and(eq(LendingTable.id, lendingId), ofBorrower(userId))
    return (await this.cancelAnnounced(which, now)) > 0
  }

  /**
   * Ends the lendings under way that were lent together (LEND-008): the
   * borrower's own, or any for a lending admin (userId null); how many
   */
  giveBackTogether(
    together: string,
    userId: string | null,
    now: Date,
  ): Promise<number> {
    const group = and(eq(LendingTable.together, together), ofBorrower(userId))
    return this.endUnderWay(group, now)
  }

  /**
   * Calls off announced lendings that were lent together (LEND-008): the
   * borrower's own, or any for a lending admin (userId null); how many
   */
  cancelTogether(
    together: string,
    userId: string | null,
    now: Date,
  ): Promise<number> {
    const group = and(eq(LendingTable.together, together), ofBorrower(userId))
    return this.cancelAnnounced(group, now)
  }

  /** Ends the open lendings that have started among `which`; how many */
  private async endUnderWay(
    which: SQL | undefined,
    now: Date,
  ): Promise<number> {
    const ended = await this.db
      .update(LendingTable)
      .set({ returnedAt: now })
      .where(and(which, lte(LendingTable.startedAt, now), open))
      .returning({ id: LendingTable.id })
    return ended.length
  }

  /** Deletes the lendings still to start among `which`; how many */
  private async cancelAnnounced(
    which: SQL | undefined,
    now: Date,
  ): Promise<number> {
    const gone = await this.db
      .delete(LendingTable)
      .where(and(which, gt(LendingTable.startedAt, now), open))
      .returning({ id: LendingTable.id })
    return gone.length
  }

  /** What a user has borrowed and not brought back, or announced */
  async openForUser(userId: string): Promise<MyLending[]> {
    const rows = await this.db
      .select({
        id: LendingTable.id,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
        together: LendingTable.together,
        title: LendingTable.title,
        item: {
          ...getTableColumns(ItemTable),
          locationName: LocationTable.name,
        },
      })
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
      .where(and(eq(LendingTable.userId, userId), open))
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
