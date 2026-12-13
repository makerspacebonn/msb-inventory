import { sql } from "drizzle-orm"
import { db } from "../db"
import { LabelPrinterMemoryTable } from "../drizzle/schema"
import {
  BROKER_KEY,
  type KeptBroker,
  keptDevice,
  readKeptBroker,
  readKeptDevice,
} from "../lib/labelPrinterMemory"
import type { LabelPrinterState } from "../lib/labelPrinterMonitor"

// The label printers' last known state, kept across restarts (PRINT-004)
export class LabelPrinterMemoryRepository {
  async load(): Promise<{ devices: LabelPrinterState[]; broker: KeptBroker }> {
    const rows = await db.select().from(LabelPrinterMemoryTable)
    const broker = rows.find((row) => row.key === BROKER_KEY)
    return {
      devices: rows
        .filter((row) => row.key !== BROKER_KEY)
        .map((row) => readKeptDevice(row.key, row.value))
        .filter((device) => device !== null),
      broker: readKeptBroker(broker?.value),
    }
  }

  async saveDevice(state: LabelPrinterState): Promise<void> {
    await this.save(state.device, keptDevice(state))
  }

  async saveBroker(broker: KeptBroker): Promise<void> {
    await this.save(BROKER_KEY, broker)
  }

  private async save(key: string, value: unknown): Promise<void> {
    await db
      .insert(LabelPrinterMemoryTable)
      .values({ key, value })
      .onConflictDoUpdate({
        target: LabelPrinterMemoryTable.key,
        set: { value, updatedAt: sql`now()` },
      })
  }
}
