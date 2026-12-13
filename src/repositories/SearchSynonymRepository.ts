import { asc, eq } from "drizzle-orm"
import type { SearchSynonym } from "../app/types"
import { type Database, db as defaultDb } from "../db"
import { SearchSynonymTable } from "../drizzle/schema"

/** Groups of words that mean the same in a search (UX-062) */
export class SearchSynonymRepository {
  constructor(private readonly db: Database = defaultDb) {}

  /** All groups, oldest first */
  list(): Promise<SearchSynonym[]> {
    return this.db
      .select()
      .from(SearchSynonymTable)
      .orderBy(asc(SearchSynonymTable.id))
  }

  /** Only the words of each group, for widening a search */
  async wordGroups(): Promise<string[][]> {
    const rows = await this.db
      .select({ words: SearchSynonymTable.words })
      .from(SearchSynonymTable)
    return rows.map(({ words }) => words)
  }

  async findById(id: number): Promise<SearchSynonym | undefined> {
    const [row] = await this.db
      .select()
      .from(SearchSynonymTable)
      .where(eq(SearchSynonymTable.id, id))
    return row
  }

  async create(words: string[]): Promise<SearchSynonym> {
    const [row] = await this.db
      .insert(SearchSynonymTable)
      .values({ words })
      .returning()
    if (!row) throw new Error("Inserting the synonyms returned nothing")
    return row
  }

  async update(
    id: number,
    fields: Partial<Pick<SearchSynonym, "words">>,
  ): Promise<SearchSynonym | undefined> {
    const [row] = await this.db
      .update(SearchSynonymTable)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(SearchSynonymTable.id, id))
      .returning()
    return row
  }

  async delete(id: number): Promise<SearchSynonym | undefined> {
    const [row] = await this.db
      .delete(SearchSynonymTable)
      .where(eq(SearchSynonymTable.id, id))
      .returning()
    return row
  }

  /** Brings a deleted group back with its id, for undo */
  async restore(group: SearchSynonym): Promise<SearchSynonym | undefined> {
    await this.db
      .insert(SearchSynonymTable)
      .overridingSystemValue()
      .values(group)
    return this.findById(group.id)
  }
}
