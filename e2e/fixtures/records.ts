import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import {
  AccessTokenTable,
  ItemTable,
  LocationTable,
  SessionTable,
  UserTable,
} from "../../src/drizzle/schema"
import { hashAccessToken, newAccessToken } from "../../src/lib/accessTokens"
import { openDatabase } from "./database"
import { uniqueName } from "./names"

// Records a test sets up in the database, and the seed's records by name
// (scripts/seed-e2e-data.ts), so no test depends on bare ids (TEST-002)

const db = openDatabase()

type NewItem = typeof ItemTable.$inferInsert

/** A new item of the test's own; a name, or more of its values */
export async function addItem(item: string | NewItem): Promise<number> {
  const [added] = await db
    .insert(ItemTable)
    .values(typeof item === "string" ? { name: item } : item)
    .returning({ id: ItemTable.id })
  return added.id
}

/** A new location of the test's own, at the top or inside another */
export async function addLocation(
  name: string,
  parentId: number | null = null,
  description: string | null = null,
): Promise<number> {
  const [added] = await db
    .insert(LocationTable)
    .values({ name, parentId, description })
    .returning({ id: LocationTable.id })
  return added.id
}

export type Member = Awaited<ReturnType<typeof aMember>>

/** A member of their own, logged in with their own session */
export async function aMember(
  rights: {
    canManageLendings?: boolean
    /** An admin whose rights wait for a new login (Kanidm's login ended) */
    adminLapsed?: boolean
  } = {},
) {
  const id = randomUUID()
  const member = {
    id,
    name: uniqueName("Mitglied"),
    email: `${id}@example.com`,
    token: `token-${id}`,
  }
  await db.insert(UserTable).values({
    id,
    name: member.name,
    email: member.email,
    canManageLendings: rights.canManageLendings ?? false,
    adminLapsedAt: rights.adminLapsed ? new Date() : null,
  })
  await db.insert(SessionTable).values({
    id,
    userId: id,
    token: member.token,
    expiresAt: new Date(Date.now() + 86_400_000),
  })
  return member
}

/** A token for AI assistants (AI-006) of a member, returned as plain text */
export async function anAccessToken(userId: string): Promise<string> {
  const token = newAccessToken()
  await db.insert(AccessTokenTable).values({
    userId,
    name: uniqueName("Zugang"),
    tokenHash: hashAccessToken(token),
  })
  return token
}

/** Exactly one record by that name, or the test stops right there */
function theOne<T>(rows: T[], what: string): T {
  if (rows.length !== 1) {
    throw new Error(`${rows.length} seeded records for ${what}, expected 1`)
  }
  return rows[0]
}

/** The id of a seeded item, e.g. "Bohrmaschine Makita" */
export async function seededItem(name: string): Promise<number> {
  const rows = await db
    .select({ id: ItemTable.id })
    .from(ItemTable)
    .where(eq(ItemTable.name, name))
  return theOne(rows, `item "${name}"`).id
}

/** The page of a seeded item, e.g. "/i/1" for "Bohrmaschine Makita" */
export const seededItemPage = async (name: string) =>
  `/i/${await seededItem(name)}`

/**
 * The id of a seeded location, e.g. "Werkstatt"; the parent's name tells
 * apart locations of the same name
 */
export async function seededLocation(
  name: string,
  parent?: string,
): Promise<number> {
  const inParent = parent
    ? eq(LocationTable.parentId, await seededLocation(parent))
    : undefined
  const rows = await db
    .select({ id: LocationTable.id })
    .from(LocationTable)
    .where(and(eq(LocationTable.name, name), inParent))
  return theOne(rows, `location "${name}"`).id
}

/** The page of a seeded location, e.g. "/locations?id=1" for "Werkstatt" */
export const seededLocationPage = async (name: string, parent?: string) =>
  `/locations?id=${await seededLocation(name, parent)}`
