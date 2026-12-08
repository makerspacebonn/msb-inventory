import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import * as schema from "../../src/drizzle/schema"
import { removeExpiredSessions } from "../../src/lib/sessionCleanup"

// PRIV-003. Works on the database directly: the app shows no sessions, and
// its own clean-up runs only once a day

const DAY = 24 * 60 * 60 * 1000

test("removes sessions 30 days after they expired, and no others", async () => {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is missing")
  const db = drizzle(url, { schema })
  const now = new Date()
  const userId = randomUUID()
  const expiresIn = (ms: number) => new Date(now.getTime() + ms)
  const sessions = {
    active: expiresIn(7 * DAY),
    "about to expire": expiresIn(60_000),
    "just expired": expiresIn(-60_000),
    "expired almost 30 days ago": expiresIn(-30 * DAY + 60_000),
    "expired over 30 days ago": expiresIn(-30 * DAY - 60_000),
    "expired a year ago": expiresIn(-365 * DAY),
  }

  try {
    await db.insert(schema.UserTable).values({
      id: userId,
      name: "Session Cleanup",
      email: `${userId}@example.com`,
    })
    await db.insert(schema.SessionTable).values(
      Object.entries(sessions).map(([name, expiresAt]) => ({
        id: `${userId} ${name}`,
        token: `${userId} ${name}`,
        userId,
        expiresAt,
        ipAddress: "203.0.113.7",
      })),
    )

    expect(await removeExpiredSessions(db, now)).toBe(2)

    const left = await db
      .select({ id: schema.SessionTable.id })
      .from(schema.SessionTable)
      .where(eq(schema.SessionTable.userId, userId))
    expect(left.map(({ id }) => id.replace(`${userId} `, "")).sort()).toEqual([
      "about to expire",
      "active",
      "expired almost 30 days ago",
      "just expired",
    ])
    expect(await removeExpiredSessions(db, now)).toBe(0)
  } finally {
    await db.delete(schema.UserTable).where(eq(schema.UserTable.id, userId))
    await db.$client.end()
  }
})
