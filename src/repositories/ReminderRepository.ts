import { and, eq, isNull, lt, or } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import {
  ItemTable,
  LendingTable,
  SentReminderTable,
  UserTable,
} from "../drizzle/schema"
import { borrowerName, borrowerOf, emailOf } from "../lib/lending"
import type { ReminderStore } from "../lib/reminderJob"
import type { RemindedLending } from "../lib/reminders"

/** What the reminders for returns read and note down (LEND-007) */
export class ReminderRepository implements ReminderStore {
  constructor(private db: Database = defaultDb) {}

  async openLendings(): Promise<RemindedLending[]> {
    const rows = await this.db
      .select({
        id: LendingTable.id,
        startedAt: LendingTable.startedAt,
        dueAt: LendingTable.dueAt,
        item: { id: ItemTable.id, name: ItemTable.name },
        userName: UserTable.name,
        userEmail: UserTable.email,
        externalName: LendingTable.externalName,
        externalContact: LendingTable.externalContact,
      })
      .from(LendingTable)
      .innerJoin(ItemTable, eq(LendingTable.itemId, ItemTable.id))
      .leftJoin(UserTable, eq(LendingTable.userId, UserTable.id))
      .where(isNull(LendingTable.returnedAt))
    return rows.map(({ id, startedAt, dueAt, item, ...who }) => {
      const borrower = borrowerOf(who)
      return {
        id,
        startedAt,
        dueAt,
        item,
        email: emailOf(borrower),
        borrower: borrowerName(borrower),
      }
    })
  }

  /** Admins and those given the lending right (LEND-003) */
  async lendingAdminEmails(): Promise<string[]> {
    const rows = await this.db
      .select({ email: UserTable.email })
      .from(UserTable)
      .where(
        or(eq(UserTable.role, "admin"), eq(UserTable.canManageLendings, true)),
      )
    return rows.flatMap(({ email }) => (email ? [email] : []))
  }

  async claim(key: string, now: Date): Promise<boolean> {
    const rows = await this.db
      .insert(SentReminderTable)
      .values({ key, sentAt: now })
      .onConflictDoNothing()
      .returning({ key: SentReminderTable.key })
    return rows.length > 0
  }

  async release(key: string): Promise<void> {
    await this.db
      .delete(SentReminderTable)
      .where(eq(SentReminderTable.key, key))
  }

  /** Forgets old marks; reminders for them are long past */
  async removeSentBefore(before: Date): Promise<number> {
    const rows = await this.db
      .delete(SentReminderTable)
      .where(and(lt(SentReminderTable.sentAt, before)))
      .returning({ key: SentReminderTable.key })
    return rows.length
  }
}
