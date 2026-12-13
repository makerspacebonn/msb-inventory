import { and, count, desc, isNotNull, isNull, or, sql } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import { ItemTable, LendingTable } from "../drizzle/schema"
import { type HelpReason, helpReason } from "../lib/homePage"

/** An item as the home page lists it: photo and name */
export type HomeItem = { id: number; name: string; imagePath: string | null }

/** Items reported missing or used up, newest report first (UX-058) */
export type Attention = {
  missing: number
  usedUp: number
  newest: (HomeItem & { kind: "missing" | "usedUp" })[]
}

const homeItem = {
  id: ItemTable.id,
  name: ItemTable.name,
  imagePath: ItemTable.imagePath,
}

const missing = isNotNull(ItemTable.missingSince)
const usedUp = isNotNull(ItemTable.usedUpSince)

/** What the home page shows besides the user's own lendings (UX-058) */
export class HomeRepository {
  constructor(private readonly db: Database = defaultDb) {}

  async attention(limit: number): Promise<Attention> {
    const reportedAt = sql`coalesce(${ItemTable.missingSince}, ${ItemTable.usedUpSince})`
    const [[counts], newest] = await Promise.all([
      this.db
        .select({
          missing: count(ItemTable.missingSince),
          usedUp: count(ItemTable.usedUpSince),
        })
        .from(ItemTable),
      this.db
        .select({ ...homeItem, missingSince: ItemTable.missingSince })
        .from(ItemTable)
        .where(or(missing, usedUp))
        .orderBy(desc(reportedAt))
        .limit(limit),
    ])
    return {
      missing: counts?.missing ?? 0,
      usedUp: counts?.usedUp ?? 0,
      newest: newest.map(({ missingSince, ...item }) => ({
        ...item,
        kind: missingSince ? "missing" : "usedUp",
      })),
    }
  }

  /** The items added last */
  newest(limit: number): Promise<HomeItem[]> {
    return this.db
      .select(homeItem)
      .from(ItemTable)
      .orderBy(desc(ItemTable.createdAt), desc(ItemTable.id))
      .limit(limit)
  }

  /**
   * A few items, picked at random, that lack a photo or a location; not
   * those reported missing or used up, which need something else first
   */
  async helpWanted(
    limit: number,
  ): Promise<(HomeItem & { reason: HelpReason })[]> {
    const rows = await this.db
      .select({ ...homeItem, locationId: ItemTable.locationId })
      .from(ItemTable)
      .where(
        and(
          or(isNull(ItemTable.imagePath), isNull(ItemTable.locationId)),
          isNull(ItemTable.missingSince),
          isNull(ItemTable.usedUpSince),
        ),
      )
      .orderBy(sql`random()`)
      .limit(limit)
    return rows.map(({ locationId, ...item }) => ({
      ...item,
      reason: helpReason({ imagePath: item.imagePath, locationId }),
    }))
  }

  /** When the open lendings started and are due, without who has them */
  openLendingTimes(): Promise<{ startedAt: Date; dueAt: Date }[]> {
    return this.db
      .select({ startedAt: LendingTable.startedAt, dueAt: LendingTable.dueAt })
      .from(LendingTable)
      .where(isNull(LendingTable.returnedAt))
  }
}
