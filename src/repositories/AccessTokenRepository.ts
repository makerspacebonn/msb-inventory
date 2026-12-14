import { and, desc, eq, isNull, ne, or } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import { AccessTokenTable, UserTable } from "../drizzle/schema"

/** What a member sees of their tokens: never the token itself */
export type AccessTokenInfo = {
  id: number
  name: string
  createdAt: Date
  lastUsedAt: Date | null
}

const info = {
  id: AccessTokenTable.id,
  name: AccessTokenTable.name,
  createdAt: AccessTokenTable.createdAt,
  lastUsedAt: AccessTokenTable.lastUsedAt,
}

/** Personal access tokens for AI assistants (AI-006) */
export class AccessTokenRepository {
  constructor(private readonly db: Database = defaultDb) {}

  async create(
    userId: string,
    name: string,
    tokenHash: string,
  ): Promise<AccessTokenInfo> {
    const [row] = await this.db
      .insert(AccessTokenTable)
      .values({ userId, name, tokenHash })
      .returning(info)
    if (!row) throw new Error("Inserting the token returned nothing")
    return row
  }

  /** A member's tokens, the newest first */
  async listFor(userId: string): Promise<AccessTokenInfo[]> {
    return this.db
      .select(info)
      .from(AccessTokenTable)
      .where(eq(AccessTokenTable.userId, userId))
      .orderBy(desc(AccessTokenTable.createdAt), desc(AccessTokenTable.id))
  }

  /** Deletes one of the member's tokens; false if they have none by that id */
  async revoke(id: number, userId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(AccessTokenTable)
      .where(
        and(eq(AccessTokenTable.id, id), eq(AccessTokenTable.userId, userId)),
      )
      .returning({ id: AccessTokenTable.id })
    return deleted.length > 0
  }

  /**
   * The member a token belongs to, unless they are banned, and notes that
   * the token was used
   */
  async ownerOfToken(tokenHash: string): Promise<{ userId: string } | null> {
    const [row] = await this.db
      .select({ id: AccessTokenTable.id, userId: AccessTokenTable.userId })
      .from(AccessTokenTable)
      .innerJoin(UserTable, eq(UserTable.id, AccessTokenTable.userId))
      .where(
        and(
          eq(AccessTokenTable.tokenHash, tokenHash),
          or(isNull(UserTable.banned), ne(UserTable.banned, true)),
        ),
      )
    if (!row) return null
    await this.db
      .update(AccessTokenTable)
      .set({ lastUsedAt: new Date() })
      .where(eq(AccessTokenTable.id, row.id))
    return { userId: row.userId }
  }
}
