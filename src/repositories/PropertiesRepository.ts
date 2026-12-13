import { sql } from "drizzle-orm"
import { db } from "../db"

// The property names items have (UX-057), e.g. "Durchmesser"

export class PropertiesRepository {
  /** Every property name in use, most used first, in its most used spelling */
  async findNamesByUsage(): Promise<string[]> {
    const result = await db.execute<{ name: string }>(
      sql`SELECT property->>'name' AS name, count(*) AS uses
          FROM items, jsonb_array_elements(properties) AS property
          GROUP BY 1 ORDER BY uses DESC, name`,
    )
    return result.rows.map((row) => row.name)
  }
}
