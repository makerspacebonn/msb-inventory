import { asc, eq, ilike, inArray, or, sql } from "drizzle-orm"
import { type Database, db as defaultDb } from "@/src/db"
import type { Location } from "../app/types"
import { type LocationInsert, LocationTable } from "../drizzle/schema"

export type LocationLabelInfo = {
  id: number
  name: string
  /** Names of the parent locations, from the root down */
  path: string[]
}

// Every location with the ids and names of its ancestors (ids includes
// the location itself), walking down from the root locations
const locationTree = sql`
  WITH RECURSIVE tree AS (
    SELECT id, name, ARRAY[id] AS ids, ARRAY[]::text[] AS ancestors
    FROM locations WHERE parent_id IS NULL
    UNION ALL
    SELECT l.id, l.name, tree.ids || l.id, tree.ancestors || tree.name::text
    FROM locations l JOIN tree ON l.parent_id = tree.id
  )`

/** What a location holds: its own sublocations, all items below it */
export type LocationContents = { sublocations: number; items: number }

/** Deeper than any real location tree; stops a loop in the data */
const MAX_DEPTH = 100

export class LocationRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  async create(location: LocationInsert): Promise<Location> {
    const [row] = await this.db
      .insert(LocationTable)
      .values(location)
      .returning()
    if (!row) throw new Error("Inserting the location returned nothing")
    return row
  }

  async update(
    id: number,
    data: Partial<LocationInsert>,
  ): Promise<Location | undefined> {
    const result = await this.db
      .update(LocationTable)
      .set(data)
      .where(eq(LocationTable.id, id))
      .returning()
    return result[0]
  }

  async findRootLocations(): Promise<Location[]> {
    return this.findByParentId(null)
  }

  async findByParentId(
    parentId: number | undefined | null,
  ): Promise<Location[]> {
    if (parentId == null) {
      return this.db.query.LocationTable.findMany({
        where: (locations, { isNull }) => isNull(locations.parentId),
      })
    }
    return this.db.query.LocationTable.findMany({
      where: (locations, { eq }) => eq(locations.parentId, parentId),
    })
  }

  /**
   * What each sublocation of `parentId` (null: the top level) holds: its own
   * sublocations, and the items in it and everything below it (UX-078)
   */
  async contentsOfChildren(
    parentId: number | null,
  ): Promise<Record<number, LocationContents>> {
    const children =
      parentId === null ? sql`parent_id IS NULL` : sql`parent_id = ${parentId}`
    const result = await this.db.execute(sql`
      WITH RECURSIVE below AS (
        SELECT id AS top, id, 0 AS depth FROM locations WHERE ${children}
        UNION ALL
        SELECT below.top, l.id, below.depth + 1
        FROM locations l JOIN below ON l.parent_id = below.id
        -- A loop in the data must not run forever
        WHERE below.depth < ${MAX_DEPTH}
      )
      SELECT
        c.id,
        (SELECT count(*) FROM locations s WHERE s.parent_id = c.id)::int
          AS sublocations,
        (SELECT count(*) FROM items i
          WHERE i.location_id IN (SELECT id FROM below WHERE below.top = c.id))::int
          AS items
      FROM locations c WHERE ${children}`)
    return Object.fromEntries(
      (result.rows as ({ id: number } & LocationContents)[]).map(
        ({ id, sublocations, items }) => [id, { sublocations, items }],
      ),
    )
  }

  async findById(id: number): Promise<Location | undefined> {
    return this.db.query.LocationTable.findFirst({
      where: (locations, { eq }) => eq(locations.id, id),
    })
  }

  /**
   * The location and its parents up to the root, the location first. Two
   * queries however deep it is (ARCH-019)
   */
  async findChainForId(locationId: number): Promise<Location[]> {
    const result = await this.db.execute(sql`
      WITH RECURSIVE chain AS (
        SELECT id, parent_id, 0 AS depth FROM locations WHERE id = ${locationId}
        UNION ALL
        SELECT l.id, l.parent_id, chain.depth + 1
        FROM locations l JOIN chain ON l.id = chain.parent_id
        -- A loop in the data must not run forever
        WHERE chain.depth < ${MAX_DEPTH}
      )
      SELECT id FROM chain ORDER BY depth`)
    const ids = (result.rows as { id: number }[]).map((row) => row.id)
    if (ids.length === 0) return []
    const rows = await this.db
      .select()
      .from(LocationTable)
      .where(inArray(LocationTable.id, ids))
    const byId = new Map(rows.map((row) => [row.id, row]))
    return ids.flatMap((id) => byId.get(id) ?? [])
  }

  async delete(id: number): Promise<boolean> {
    const result = await this.db
      .delete(LocationTable)
      .where(eq(LocationTable.id, id))
      .returning()
    return result.length > 0
  }

  /**
   * Restore a deleted location with its original ID.
   * Overrides the generated id, like the other restores; returns the row with
   * the same field names as every other query
   */
  async restore(
    location: Partial<Location> & { id: number; name: string },
  ): Promise<Location | null> {
    const [restored] = await this.db
      .insert(LocationTable)
      .overridingSystemValue()
      .values({
        id: location.id,
        name: location.name,
        description: location.description ?? null,
        parentId: location.parentId ?? null,
        parentLocationMarker: location.parentLocationMarker ?? null,
        imagePath: location.imagePath ?? null,
      })
      .returning()
    return restored ?? null
  }

  /**
   * Locations whose name or description holds the query; name matches first
   * (UX-065)
   */
  async search(query: string, limit = 20): Promise<Location[]> {
    const pattern = `%${query}%`
    const nameMatches = ilike(LocationTable.name, pattern)
    return this.db.query.LocationTable.findMany({
      where: or(nameMatches, ilike(LocationTable.description, pattern)),
      orderBy: [
        sql`CASE WHEN ${nameMatches} THEN 0 ELSE 1 END`,
        asc(LocationTable.name),
      ],
      limit,
    })
  }

  /**
   * Like search, each with the names of its parents from the root down:
   * two queries however many and however deep they are (ARCH-019)
   */
  async searchWithPaths(
    query: string,
    limit = 20,
  ): Promise<(Location & { parentNames: string[] })[]> {
    const found = await this.search(query, limit)
    const paths = await this.findPaths(found.map((location) => location.id))
    return found.map((location) => ({
      ...location,
      parentNames: paths.get(location.id) ?? [],
    }))
  }

  /** The names of each location's parents from the root down, by id */
  async findPaths(ids: number[]): Promise<Map<number, string[]>> {
    const info = await this.findLabelInfo(ids)
    return new Map(info.map(({ id, path }) => [id, path]))
  }

  /**
   * Name and parent path (names from the root down) of the given
   * locations, for labels
   */
  async findLabelInfo(ids: number[]): Promise<LocationLabelInfo[]> {
    if (ids.length === 0) return []
    const result = await this.db.execute(sql`
      ${locationTree}
      SELECT id, name, ancestors AS path FROM tree
      WHERE id IN (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )})`)
    return result.rows as LocationLabelInfo[]
  }

  /** A location and all its sublocations, in tree order */
  async findSubtree(id: number): Promise<LocationLabelInfo[]> {
    const result = await this.db.execute(sql`
      ${locationTree}
      SELECT id, name, ancestors AS path FROM tree
      WHERE ${id} = ANY(ids)
      ORDER BY ancestors || name`)
    return result.rows as LocationLabelInfo[]
  }

  /**
   * Items stored in a location or any of its sublocations, sorted by
   * location (in tree order) and name
   */
  async findItemsInSubtree(
    id: number,
  ): Promise<{ id: number; name: string }[]> {
    const result = await this.db.execute(sql`
      ${locationTree}
      SELECT items.id, items.name FROM items
      JOIN tree ON items.location_id = tree.id
      WHERE ${id} = ANY(tree.ids)
      ORDER BY tree.ancestors || tree.name::text, items.name`)
    return result.rows as { id: number; name: string }[]
  }
}
