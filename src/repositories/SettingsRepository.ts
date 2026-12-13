import { eq } from "drizzle-orm"
import type { Settings } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import { SettingsTable } from "../drizzle/schema"

/** The id of the one settings row */
export const SETTINGS_ID = 1

/** What admins set for the whole app (PRIV-009) */
export class SettingsRepository {
  constructor(private readonly db: Database = defaultDb) {}

  /** The settings; the defaults, written once, if the row is missing */
  async current(): Promise<Settings> {
    const [row] = await this.db
      .select()
      .from(SettingsTable)
      .where(eq(SettingsTable.id, SETTINGS_ID))
    if (row) return row
    await this.db
      .insert(SettingsTable)
      .values({ id: SETTINGS_ID })
      .onConflictDoNothing()
    const [created] = await this.db.select().from(SettingsTable)
    if (!created) throw new Error("The settings row is missing")
    return created
  }

  async findById(id: number): Promise<Settings | undefined> {
    return id === SETTINGS_ID ? this.current() : undefined
  }

  async update(
    id: number,
    fields: Partial<Omit<Settings, "id">>,
  ): Promise<Settings | undefined> {
    const [row] = await this.db
      .update(SettingsTable)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(SettingsTable.id, id))
      .returning()
    return row
  }
}
