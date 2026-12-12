import { sql } from "drizzle-orm"
import { type Database, db as defaultDb } from "../db"

/**
 * OPS-004: the image file names something in the database still names:
 * items and locations, and every changelog entry (before and after), since
 * undoing it brings the image back.
 */
export class ImageReferenceRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  async findReferencedNames(): Promise<Set<string>> {
    // The changelog keeps values as json; a value that isn't a list of
    // names (or is missing) names nothing
    const rows = await this.db.execute<{ name: string | null }>(sql`
      select image_path as name from items
      union select unnest(extra_image_paths) from items
      union select image_path from locations
      union select v->>'imagePath'
        from changelog, lateral (values (before_values::jsonb), (after_values::jsonb)) as c(v)
      union select jsonb_array_elements_text(
          case when jsonb_typeof(v->'extraImagePaths') = 'array'
            then v->'extraImagePaths' else '[]'::jsonb end)
        from changelog, lateral (values (before_values::jsonb), (after_values::jsonb)) as c(v)
    `)
    return new Set(rows.rows.flatMap((row) => (row.name ? [row.name] : [])))
  }
}
