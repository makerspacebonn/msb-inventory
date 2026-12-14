import { and, asc, count, desc, eq, lt, max, min } from "drizzle-orm"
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

  /**
   * The role and Kanidm logins of a user, for confirming admin rights
   * (SEC-010); null if there is no such user
   */
  async findAdminCheck(userId: string) {
    const [user] = await this.db
      .select({ role: UserTable.role })
      .from(UserTable)
      .where(eq(UserTable.id, userId))
    if (!user) return null
    const kanidmAccounts = await this.db
      .select({
        accountId: AccountTable.id,
        idToken: AccountTable.idToken,
        updatedAt: AccountTable.updatedAt,
      })
      .from(AccountTable)
      .where(
        and(
          eq(AccountTable.userId, userId),
          eq(AccountTable.providerId, "kanidm"),
        ),
      )
    return { role: user.role, kanidmAccounts }
  }

  /** Id and role of a user, if there is one */
  async findRole(userId: string) {
    const [user] = await this.db
      .select({ id: UserTable.id, role: UserTable.role })
      .from(UserTable)
      .where(eq(UserTable.id, userId))
    return user
  }

  /** The lending right (LEND-003) and when admin rights lapsed, if they did */
  async findRights(userId: string) {
    const [row] = await this.db
      .select({
        hasLendingRight: UserTable.canManageLendings,
        lapsedAt: UserTable.adminLapsedAt,
      })
      .from(UserTable)
      .where(eq(UserTable.id, userId))
    return row
  }

  /** Sets the role; `lapsed` notes that admin rights ended (SEC-010) */
  async setRole(userId: string, role: string, lapsed: boolean): Promise<void> {
    await this.db
      .update(UserTable)
      .set({ role, adminLapsedAt: lapsed ? new Date() : null })
      .where(eq(UserTable.id, userId))
  }

  /**
   * Sets the role Kanidm's groups give. A new login with Kanidm's answer
   * ends a pause of the admin rights (SEC-010)
   */
  async setRoleFromKanidm(userId: string, role: string): Promise<void> {
    await this.db
      .update(UserTable)
      .set({ role, adminLapsedAt: null })
      .where(eq(UserTable.id, userId))
  }

  /** The Kanidm identities linked to a user (SEC-011) */
  async findKanidmAccountIds(userId: string): Promise<string[]> {
    const linked = await this.db
      .select({ accountId: AccountTable.accountId })
      .from(AccountTable)
      .where(
        and(
          eq(AccountTable.userId, userId),
          eq(AccountTable.providerId, "kanidm"),
        ),
      )
    return linked.map((row) => row.accountId)
  }

  /** Removes sessions that expired before the given time; returns how many */
  async removeSessionsExpiredBefore(before: Date): Promise<number> {
    const removed = await this.db
      .delete(SessionTable)
      .where(lt(SessionTable.expiresAt, before))
      .returning({ id: SessionTable.id })
    return removed.length
  }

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
      // An aggregate without GROUP BY always gives one row
      changes: changes ?? { count: 0, first: null, last: null },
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
