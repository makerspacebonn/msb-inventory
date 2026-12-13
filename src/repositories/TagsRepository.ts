import { sql } from "drizzle-orm"
import { db } from "../db"

export type TagCount = { tag: string; count: number }

/** Takes % and _ in a search literally */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&")

const CACHE_TTL_MS = 60 * 1000 // 1 minute

let tagsCache: {
  tags: string[]
  timestamp: number
} | null = null

export class TagsRepository {
  // All tags, most used first (cached)
  private async findAllByUsage(): Promise<string[]> {
    const now = Date.now()

    // Cache all tags with their counts for filtering
    if (!tagsCache || now - tagsCache.timestamp > CACHE_TTL_MS) {
      const result = await db.execute<{ tag: string }>(
        sql`SELECT unnest(tags) as tag, COUNT(*) as count FROM items WHERE tags IS NOT NULL GROUP BY tag ORDER BY count DESC`,
      )
      const tags = result.rows
        .map((row) => row.tag)
        .filter((tag): tag is string => tag !== null)

      tagsCache = { tags, timestamp: now }
    }
    return tagsCache.tags
  }

  async findTopTags(limit: number): Promise<string[]> {
    return (await this.findAllByUsage()).slice(0, limit)
  }

  async findUniqueTags(search?: string): Promise<string[]> {
    const allTags = await this.findAllByUsage()
    let filteredTags = allTags
    if (search) {
      filteredTags = allTags.filter((tag) =>
        tag.toLowerCase().includes(search.toLowerCase()),
      )
    }

    // Return top 10 most relevant (already sorted by count)
    return filteredTags.slice(0, 10)
  }

  /**
   * Tags with how many items carry them, most used first; uncached, so a
   * tag just given is there at once. `search` is part of the tag, any case
   */
  async countTags(
    search: string | undefined,
    limit: number,
  ): Promise<{ tags: TagCount[]; total: number }> {
    const filter = search
      ? sql`WHERE tag ILIKE ${`%${escapeLike(search)}%`}`
      : sql``
    const result = await db.execute<{
      tag: string
      count: number
      total: number
    }>(
      sql`SELECT tag, count(*)::int AS count, (count(*) OVER ())::int AS total
          FROM items, unnest(tags) AS tag ${filter}
          GROUP BY tag ORDER BY count DESC, tag LIMIT ${limit}`,
    )
    return {
      tags: result.rows.map(({ tag, count }) => ({ tag, count })),
      total: result.rows[0]?.total ?? 0,
    }
  }

  invalidateCache(): void {
    tagsCache = null
  }
}
