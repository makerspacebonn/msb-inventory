import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm"
import type { Item, PaginatedResult } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  type ItemInsert,
  ItemTable,
  LocationTable,
  UserTable,
} from "../drizzle/schema"
import { MAX_FILTER_RESULTS, TEXT_SEARCH_LIMIT } from "../lib/listLimits"
import { type PhotoDescription, photoSearchTerms } from "../lib/photoMatch"
import type { Facet, SearchFacets } from "../lib/searchFacets"
import {
  containsLike,
  itemIdIn,
  type ParsedSearch,
  parseSearchQuery,
  patternToLike,
  propertyFilter,
  type SearchFlag,
  wordStartRegex,
} from "../lib/searchQuery"
import { MIN_NAME_LENGTH, type SimilarItemsInput } from "../lib/similarItems"
import { expandSearchText, hasSynonyms, type SearchTerm } from "../lib/synonyms"
import { SearchSynonymRepository } from "./SearchSynonymRepository"

// Item columns plus the name of the item's direct location, for item lists
/** One result's ranking, see explainRanking */
export type SearchRanking = {
  id: number
  name: string
  /** Shares of the text rank by weight: A, B, C, D */
  nameShare: number
  tagShare: number
  detailShare: number
  textShare: number
  textRank: number
  /** Whether it has the searched words themselves, not only synonyms */
  ownWords: boolean
  /** Where the name has the text: 2 a word starts with it, 1 inside a word, 0 not at all */
  nameMatch: number
  similarity: number
  /** What the results are sorted by */
  score: number
  fullText: boolean
}

const itemWithLocationName = {
  ...getTableColumns(ItemTable),
  locationName: LocationTable.name,
}

/** A used-up consumable on the shopping list (STOCK-002) */
export type ShoppingItem = Item & {
  /** Name of who ordered it; null if nobody did or the account has none */
  orderedByName: string | null
}

export class ItemRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  /**
   * The used-up consumables with who ordered them (STOCK-002), the ones
   * used up longest first
   */
  async shoppingList(): Promise<ShoppingItem[]> {
    const rows = await this.db
      .select({
        item: ItemTable,
        locationName: LocationTable.name,
        orderedByName: UserTable.name,
      })
      .from(ItemTable)
      .leftJoin(LocationTable, eq(LocationTable.id, ItemTable.locationId))
      .leftJoin(UserTable, eq(UserTable.id, ItemTable.orderedBy))
      .where(
        and(eq(ItemTable.consumable, true), isNotNull(ItemTable.usedUpSince)),
      )
      .orderBy(asc(ItemTable.usedUpSince), asc(ItemTable.id))
    return rows.map(({ item, locationName, orderedByName }) => ({
      ...item,
      locationName,
      orderedByName,
    }))
  }

  /**
   * What the list of all items can be narrowed by (UX-073): the most used
   * tags and categories, and how many items each on/off filter keeps
   */
  async overallFacets(tagLimit: number): Promise<SearchFacets> {
    const [tags, categories, flags] = await Promise.all([
      this.db.execute<Facet>(sql`
        SELECT tag AS value, count(*)::int AS count
        FROM ${ItemTable}, unnest(${ItemTable.tags}) AS tag
        GROUP BY tag ORDER BY count DESC, tag LIMIT ${tagLimit}`),
      this.db.execute<Facet>(sql`
        SELECT ${ItemTable.category} AS value, count(*)::int AS count
        FROM ${ItemTable} WHERE ${ItemTable.category} IS NOT NULL
        GROUP BY value ORDER BY count DESC, value`),
      this.db.execute<Record<SearchFlag, number>>(sql`
        SELECT
          count(*) FILTER (WHERE ${ItemTable.locationId} IS NULL)::int AS "withoutLocation",
          count(*) FILTER (WHERE ${ItemTable.missingSince} IS NOT NULL)::int AS "missing",
          count(*) FILTER (WHERE ${ItemTable.usedUpSince} IS NOT NULL)::int AS "usedUp",
          count(*) FILTER (WHERE ${WITHOUT_PHOTO})::int AS "withoutPhoto",
          count(*) FILTER (WHERE ${ItemTable.consumable})::int AS "consumable"
        FROM ${ItemTable}`),
    ])
    return {
      tags: tags.rows,
      categories: categories.rows,
      flags: flags.rows[0] ?? {
        withoutLocation: 0,
        missing: 0,
        usedUp: 0,
        withoutPhoto: 0,
        consumable: 0,
      },
    }
  }

  async upsert(item: Partial<Item>): Promise<Item[] | undefined> {
    if (item.id) {
      return this.db
        .update(ItemTable)
        .set({ ...item, updatedAt: new Date() })
        .where(eq(ItemTable.id, item.id))
        .returning()
    }
    return this.db
      .insert(ItemTable)
      .values(item as ItemInsert)
      .returning()
  }
  async findById(id: number): Promise<Item | undefined> {
    const item: Item | undefined = await this.db.query.ItemTable.findFirst({
      where: (items, { eq }) => eq(items.id, id),
    })
    return item
  }
  /** Id and name of the given items, e.g. for labels */
  async findNames(ids: number[]): Promise<{ id: number; name: string }[]> {
    if (ids.length === 0) return []
    return this.db
      .select({ id: ItemTable.id, name: ItemTable.name })
      .from(ItemTable)
      .where(inArray(ItemTable.id, ids))
  }

  /** Items by id, in the order asked for; missing ones are left out */
  async findByIds(ids: number[]): Promise<Item[]> {
    if (ids.length === 0) return []
    const items: Item[] = await this.db.query.ItemTable.findMany({
      where: (items, { inArray }) => inArray(items.id, ids),
    })
    const byId = new Map(items.map((item) => [item.id, item]))
    return [...new Set(ids)].flatMap((id) => byId.get(id) ?? [])
  }
  async findLatest(): Promise<Item[]> {
    return this.db.query.ItemTable.findMany({
      orderBy: (items, { desc }) => [desc(items.id)],
      limit: MAX_FILTER_RESULTS,
    })
  }

  async findPaginated(page = 1, pageSize = 24): Promise<PaginatedResult<Item>> {
    const offset = (page - 1) * pageSize

    const [items, totalResult] = await Promise.all([
      this.db
        .select(itemWithLocationName)
        .from(ItemTable)
        .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
        .orderBy(desc(ItemTable.createdAt))
        .limit(pageSize)
        .offset(offset),
      this.db.select({ count: count() }).from(ItemTable),
    ])

    const total = totalResult[0]?.count ?? 0
    const totalPages = Math.ceil(total / pageSize)

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    }
  }
  async findByLocationId(locationId: number): Promise<Item[]> {
    return this.db.query.ItemTable.findMany({
      where: (items, { eq }) => eq(items.locationId, locationId),
    })
  }

  async delete(id: number): Promise<boolean> {
    const result = await this.db
      .delete(ItemTable)
      .where(eq(ItemTable.id, id))
      .returning()
    return result.length > 0
  }

  /**
   * Restore a deleted item with its original ID.
   * Uses raw SQL INSERT to bypass the auto-increment behavior.
   */
  async restore(item: Partial<Item> & { id: number }): Promise<Item | null> {
    const result = await this.db
      .insert(ItemTable)
      .values({
        ...item,
        createdAt: item.createdAt ?? new Date(),
      } as ItemInsert)
      .returning()
    return result[0] ?? null
  }

  /**
   * Full-text search over items. The query may contain category filters
   * (`cat:"Name"`, `tag:Akku`, `cat:Elektro*`) and on/off filters like `ohne:ort`
   * next to free text, see searchQuery.ts. A text search returns the best
   * `textLimit` matches.
   */
  async search(query: string, textLimit = TEXT_SEARCH_LIMIT): Promise<Item[]> {
    const parsed = parseSearchQuery(query)
    if (!searchesForAnything(parsed)) return this.findLatest()

    const results = this.db
      .select(itemWithLocationName)
      .from(ItemTable)
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
    const filters = searchFilters(parsed)

    // Browsing by filters only: all matching items, alphabetically
    if (!parsed.text) {
      return results
        .where(filters)
        .orderBy(asc(ItemTable.name))
        .limit(MAX_FILTER_RESULTS)
    }

    const match = textMatch(parsed.text, await this.searchTerms(parsed.text))
    return results
      .where(and(match.where, filters))
      .orderBy(...match.order)
      .limit(textLimit)
  }

  /** The search text in parts, each with its synonyms (UX-062) */
  async searchTerms(text: string): Promise<SearchTerm[]> {
    return expandSearchText(
      text,
      await new SearchSynonymRepository(this.db).wordGroups(),
    )
  }

  /**
   * Why a search ranks its results as it does, for the dev server: each
   * weight's share of the text rank (A name, B tags, C category, manufacturer
   * and model, D description and notes), the whole text rank, the
   * similarity of the text, and the score they add up to. Same order and
   * filters as `search`; a search without text has nothing to rank
   */
  async explainRanking(query: string): Promise<SearchRanking[]> {
    const parsed = parseSearchQuery(query)
    if (!parsed.text) return []
    const terms = await this.searchTerms(parsed.text)
    const match = textMatch(parsed.text, terms)
    const rank = textRanking(parsed.text, terms)
    // The rank of the words under one weight only
    const share = (weight: "a" | "b" | "c" | "d") =>
      sql<number>`ts_rank(ts_filter(search_vector, ${`{${weight}}`}::"char"[]), ${rank.query})`.mapWith(
        Number,
      )
    return this.db
      .select({
        id: ItemTable.id,
        name: ItemTable.name,
        nameShare: share("a"),
        tagShare: share("b"),
        detailShare: share("c"),
        textShare: share("d"),
        textRank: rank.textRank,
        ownWords: rank.ownWords,
        nameMatch: rank.nameMatch,
        similarity: rank.similarity,
        score: rank.score,
        fullText: rank.fullText,
      })
      .from(ItemTable)
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
      .where(and(match.where, searchFilters(parsed)))
      .orderBy(...match.order)
      .limit(TEXT_SEARCH_LIMIT)
  }

  /**
   * Items sharing at least one signal with the AI description of a photo
   * (words, name, category or tags), with the raw text rank and name
   * similarity. Ranking happens in rankPhotoMatches (photoMatch.ts).
   */
  async findPhotoCandidates(description: PhotoDescription) {
    const photo = photoSignals(description)
    return this.db
      .select({ ...itemWithLocationName, ...photo.columns })
      .from(ItemTable)
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
      .where(or(...photo.signals))
      .limit(300)
  }

  /**
   * Candidates for "is it one of those?" when adding an item: items with a
   * similar name, and with a photo description also the photo candidates.
   * Ranking happens in rankSimilarItems (similarItems.ts).
   */
  async findSimilarCandidates({ name, description }: SimilarItemsInput) {
    const nameScore =
      sql<number>`greatest(similarity(${ItemTable.name}, ${name}),
        word_similarity(${name}, ${ItemTable.name}))`.mapWith(Number)
    const zero = sql<number>`0`.mapWith(Number)
    const photo = description
      ? photoSignals(description)
      : { columns: { textRank: zero, nameSimilarity: zero }, signals: [] }
    const signals = [...photo.signals]
    if (name.length >= MIN_NAME_LENGTH) {
      signals.push(sql`${nameScore} >= 0.3`)
    }
    // Without any signal, or() is empty and would match every item
    if (signals.length === 0) return []
    return this.db
      .select({ ...itemWithLocationName, ...photo.columns, nameScore })
      .from(ItemTable)
      .leftJoin(LocationTable, eq(ItemTable.locationId, LocationTable.id))
      .where(or(...signals))
      .limit(300)
  }
}

/** Conditions and raw scores of the photo match, see findPhotoCandidates */
function photoSignals(description: PhotoDescription) {
  const terms = photoSearchTerms(description)
  const query = sql`websearch_to_tsquery('german', ${terms})`
  const lowerTags = description.tags.map((tag) => tag.trim().toLowerCase())

  const signals: SQL[] = [
    sql`search_vector @@ ${query}`,
    sql`word_similarity(${description.name}, ${ItemTable.name}) > 0.4`,
  ]
  if (description.category) {
    signals.push(
      sql`${ItemTable.category} ILIKE ${patternToLike(description.category)}`,
    )
  }
  if (lowerTags.length > 0) {
    signals.push(sql`EXISTS (
      SELECT 1 FROM unnest(${ItemTable.tags}) AS item_tag
      WHERE lower(item_tag) IN (${sql.join(
        lowerTags.map((tag) => sql`${tag}`),
        sql`, `,
      )})
    )`)
  }

  const columns = {
    // Normalized to 0..1 (rank / (rank + 1))
    textRank: sql<number>`ts_rank(search_vector, ${query}, 32)`.mapWith(Number),
    nameSimilarity:
      sql<number>`word_similarity(${description.name}, ${ItemTable.name})`.mapWith(
        Number,
      ),
  }
  return { columns, signals }
}

/** Whether a search asks for more than the latest items */
/** Items whose main photo is missing; further photos come only after one */
const WITHOUT_PHOTO = sql`coalesce(${ItemTable.imagePath}, '') = ''`

function searchesForAnything({
  text,
  categories,
  tags,
  properties,
  withoutLocation,
  missing,
  usedUp,
  withoutPhoto,
  consumable,
}: ParsedSearch): boolean {
  return Boolean(
    text ||
      categories.length > 0 ||
      tags.length > 0 ||
      properties.length > 0 ||
      withoutLocation ||
      missing ||
      usedUp ||
      withoutPhoto ||
      consumable,
  )
}

/** The filters of a search: categories, tags, properties and flags */
function searchFilters({
  categories,
  tags,
  properties,
  withoutLocation,
  missing,
  usedUp,
  withoutPhoto,
  consumable,
}: ParsedSearch): SQL | undefined {
  // An item has one category, so several filters mean "any of them"
  const categoryFilter =
    categories.length > 0
      ? or(
          ...categories.map(
            (category) =>
              sql`${ItemTable.category} ILIKE ${patternToLike(category)}`,
          ),
        )
      : undefined

  // Tags narrow down: an item must have every filtered tag
  const tagFilters = tags.map(
    (tag) => sql`EXISTS (
      SELECT 1 FROM unnest(${ItemTable.tags}) AS item_tag
      WHERE item_tag ILIKE ${patternToLike(tag)}
    )`,
  )
  // Properties narrow down too; the name is compared ignoring case (UX-057)
  const propertyFilters = properties.map(propertyFilter).map(
    ({ name, value }) => sql`EXISTS (
      SELECT 1 FROM jsonb_array_elements(${ItemTable.properties}) AS property
      WHERE lower(property->>'name') = lower(${name})
      ${value === null ? sql`` : sql`AND property->>'value' ILIKE ${patternToLike(value)}`}
    )`,
  )
  return and(
    categoryFilter,
    ...tagFilters,
    ...propertyFilters,
    withoutLocation ? isNull(ItemTable.locationId) : undefined,
    missing ? isNotNull(ItemTable.missingSince) : undefined,
    usedUp ? isNotNull(ItemTable.usedUpSince) : undefined,
    withoutPhoto ? WITHOUT_PHOTO : undefined,
    consumable ? eq(ItemTable.consumable, true) : undefined,
  )
}

/**
 * How well an item fits a search text: its full-text rank (weighted by
 * where the words are, see the schema) and how similar its whole text is.
 * The search sorts by `score`; explainRanking shows the parts
 */
function textRanking(text: string, terms: readonly SearchTerm[]) {
  const words = (word: string) => sql`plainto_tsquery('german', ${word})`
  const own = words(text)
  // Each part of the text or one of its synonyms (UX-062)
  const query = hasSynonyms(terms)
    ? sql.join(
        terms.map(
          ({ text, alternatives }) =>
            sql`(${sql.join([text, ...alternatives].map(words), sql` || `)})`,
        ),
        sql` && `,
      )
    : own
  const textRank = sql<number>`ts_rank(search_vector, ${query})`.mapWith(Number)
  const similarity = sql<number>`similarity(searchable_text, ${text})`.mapWith(
    Number,
  )
  // The name's words count by weight A, so its stems match too ("Akkus")
  const nameWords = sql`ts_filter(search_vector, '{a}'::"char"[]) @@ ${query}`
  return {
    query,
    fullText: sql<boolean>`search_vector @@ ${query}`,
    /**
     * Where the name has the text (UX-081): 2 a word starts with it (or has
     * it as a whole word), 1 somewhere inside a word, 0 not at all
     */
    nameMatch: sql<number>`(CASE
      WHEN ${nameWords} OR ${ItemTable.name} ~* ${wordStartRegex(text)} THEN 2
      WHEN ${ItemTable.name} ILIKE ${containsLike(text)} THEN 1
      ELSE 0 END)`.mapWith(Number),
    /** Whether the item has the searched words themselves, not only synonyms */
    ownWords: sql<boolean>`search_vector @@ ${own}`,
    textRank,
    similarity,
    score: sql<number>`(${textRank} * 2 + ${similarity})`.mapWith(Number),
  }
}

/** The search text with each synonym in place of its word, one at a time */
function textsWithSynonyms(terms: readonly SearchTerm[]): string[] {
  return terms.flatMap(({ alternatives }, index) =>
    alternatives.map((alternative) =>
      terms
        .map((term, at) => (at === index ? alternative : term.text))
        .join(" "),
    ),
  )
}

/**
 * Which items a search text finds, best first. A number as on a label
 * finds that item first (UX-048); the text still finds everything that
 * contains it
 */
function textMatch(
  text: string,
  terms: readonly SearchTerm[],
): { where: SQL | undefined; order: SQL[] } {
  const id = itemIdIn(text)
  const thatItem = id === null ? undefined : eq(ItemTable.id, id)
  const rank = textRanking(text, terms)
  const where = or(
    rank.fullText,
    sql`searchable_text % ${text}`,
    // The tags are part of the searchable text (UX-061)
    ...[text, ...textsWithSynonyms(terms)].map(
      (variant) => sql`searchable_text ILIKE ${`%${variant}%`}`,
    ),
    thatItem,
  )
  // Postgres refuses a constant in ORDER BY, so the ID only adds a term
  // when there is one
  const order = [
    ...(thatItem ? [sql`${thatItem} DESC`] : []),
    // Items with the searched words come before those found by a synonym
    // only (UX-062)
    ...(hasSynonyms(terms) ? [sql`${rank.ownWords} DESC`] : []),
    // Names with a word that starts with the text first, then names with
    // it inside a word, so a word start finds what members mean (UX-081)
    sql`${rank.nameMatch} DESC`,
    sql`${rank.score} DESC`,
    desc(ItemTable.id),
  ]
  return { where, order }
}
