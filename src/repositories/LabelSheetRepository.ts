import { eq } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"
import { LabelSheetTable } from "../drizzle/schema"
import {
  applyLabelSheetChange,
  EMPTY_LABEL_SHEET,
  type LabelSheetChange,
  type LabelSheetState,
  labelSheetStateSchema,
} from "../lib/labelSheetState"

/** A stored sheet that no longer fits the schema starts over empty */
function parseState(stored: unknown): LabelSheetState {
  const parsed = labelSheetStateSchema.safeParse(stored)
  return parsed.success ? parsed.data : EMPTY_LABEL_SHEET
}

export class LabelSheetRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  async find(userId: string): Promise<LabelSheetState> {
    const [row] = await this.db
      .select({ state: LabelSheetTable.state })
      .from(LabelSheetTable)
      .where(eq(LabelSheetTable.userId, userId))
    return row ? parseState(row.state) : EMPTY_LABEL_SHEET
  }

  /**
   * Applies a change to the stored sheet. The row is locked while changing
   * it, so changes from two devices at the same time both count.
   */
  async change(
    userId: string,
    change: LabelSheetChange,
  ): Promise<LabelSheetState> {
    return this.db.transaction(async (tx) => {
      await tx
        .insert(LabelSheetTable)
        .values({ userId, state: EMPTY_LABEL_SHEET })
        .onConflictDoNothing()
      const [row] = await tx
        .select({ state: LabelSheetTable.state })
        .from(LabelSheetTable)
        .where(eq(LabelSheetTable.userId, userId))
        .for("update")
      const next = applyLabelSheetChange(parseState(row?.state), change)
      await tx
        .update(LabelSheetTable)
        .set({ state: next, updatedAt: new Date() })
        .where(eq(LabelSheetTable.userId, userId))
      return next
    })
  }
}
