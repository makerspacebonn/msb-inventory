import { sql } from "drizzle-orm"
import { db } from "../db"
import { type PropertyUsage, usageOf } from "../lib/itemProperties"

// The property names items have (UX-057), e.g. "Durchmesser"

export class PropertiesRepository {
  /** Every property name in use, most used first, in its most used spelling */
  async findNamesByUsage(): Promise<string[]> {
    return (await this.findUsage()).map(({ name }) => name)
  }

  /**
   * The property names in use with their values, both most used first, to
   * suggest while typing (UX-057)
   */
  async findUsage(): Promise<PropertyUsage[]> {
    const result = await db.execute<{
      name: string
      value: string
      uses: number
    }>(
      sql`SELECT property->>'name' AS name, property->>'value' AS value,
                 count(*)::int AS uses
          FROM items, jsonb_array_elements(properties) AS property
          GROUP BY 1, 2`,
    )
    return usageOf(result.rows)
  }
}
