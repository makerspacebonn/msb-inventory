import { and, asc, count, desc, eq, max, min } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import {
  AccountTable,
  ChangelogTable,
  DeletedUserTable,
  SessionTable,
  UserTable,
} from "../drizzle/schema"
import { LabelSheetRepository } from "./LabelSheetRepository"

export class UserRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  async findAll() {
    return this.db
      .select({
        id: UserTable.id,
        name: UserTable.name,
        email: UserTable.email,
        role: UserTable.role,
        canManageLendings: UserTable.canManageLendings,
      })
      .from(UserTable)
      .orderBy(asc(UserTable.name), asc(UserTable.email))
  }

  /** Gives or takes the right to manage all lendings (LEND-003) */
  async setLendingRight(userId: string, allowed: boolean): Promise<boolean> {
    const changed = await this.db
      .update(UserTable)
      .set({ canManageLendings: allowed })
      .where(eq(UserTable.id, userId))
      .returning({ id: UserTable.id })
    return changed.length > 0
  }

  /**
   * Everything stored about a person, for requests under Art. 15 DSGVO. Of
   * tokens and passwords only that they exist: they would allow logging in.
   * A new table with personal data belongs here, too
   */
  async findStoredData(userId: string) {
    const [user] = await this.db
      .select()
      .from(UserTable)
      .where(eq(UserTable.id, userId))
    if (!user) return null

    const [sessions, logins, labelSheet, [changes]] = await Promise.all([
      this.db
        .select({
          id: SessionTable.id,
          ipAddress: SessionTable.ipAddress,
          userAgent: SessionTable.userAgent,
          createdAt: SessionTable.createdAt,
          expiresAt: SessionTable.expiresAt,
        })
        .from(SessionTable)
        .where(eq(SessionTable.userId, userId))
        .orderBy(desc(SessionTable.createdAt)),
      this.db
        .select({
          id: AccountTable.id,
          providerId: AccountTable.providerId,
          accountId: AccountTable.accountId,
          createdAt: AccountTable.createdAt,
        })
        .from(AccountTable)
        .where(eq(AccountTable.userId, userId))
        .orderBy(asc(AccountTable.createdAt)),
      new LabelSheetRepository(this.db).find(userId),
      this.db
        .select({
          count: count(),
          first: min(ChangelogTable.changedAt),
          last: max(ChangelogTable.changedAt),
        })
        .from(ChangelogTable)
        .where(eq(ChangelogTable.userId, userId)),
    ])
    return {
      user,
      sessions,
      logins,
      collectedLabels: labelSheet.entries.map((entry) => entry.name),
      changes,
    }
  }

  /**
   * Deletes an account. The database removes its sessions, login connections
   * and label sheet with it; the changelog keeps the changes. Its id is
   * remembered, so restoring a backup doesn't bring it back
   */
  /** SEC-011: the next login with this service links again by email */
  async removeLogin(userId: string, loginId: string): Promise<boolean> {
    const removed = await this.db
      .delete(AccountTable)
      .where(and(eq(AccountTable.id, loginId), eq(AccountTable.userId, userId)))
      .returning({ id: AccountTable.id })
    return removed.length > 0
  }

  async delete(userId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(UserTable)
        .where(eq(UserTable.id, userId))
        .returning({ id: UserTable.id })
      if (deleted.length === 0) return false
      await tx.insert(DeletedUserTable).values({ userId }).onConflictDoNothing()
      return true
    })
  }
}
