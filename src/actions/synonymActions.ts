import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { idSchema, input } from "@/src/lib/input"
import { searchTextSchema } from "@/src/lib/listLimits"
import { parseSearchQuery } from "@/src/lib/searchQuery"
import { alsoSearched } from "@/src/lib/synonyms"
import {
  createSynonymGroupAs,
  deleteSynonymGroupAs,
  updateSynonymGroupAs,
} from "@/src/lib/synonymWrites"
import { MAX_TEXT_LENGTH } from "@/src/lib/textLimits"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { SearchSynonymRepository } from "@/src/repositories/SearchSynonymRepository"

// Words that mean the same in a search (UX-062): admins keep the list on
// the settings page

/** The words as typed, "Schieblehre, Messschieber"; checked on saving */
const wordsSchema = z.string().max(MAX_TEXT_LENGTH)

export const fetchSynonymGroups = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(() => new SearchSynonymRepository().list())

export const createSynonymGroup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ words: wordsSchema })))
  .handler(async ({ data, context }) => {
    await createSynonymGroupAs(data.words, context.userId)
  })

export const updateSynonymGroup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ id: idSchema, words: wordsSchema })))
  .handler(async ({ data, context }) => {
    await updateSynonymGroupAs(data.id, data.words, context.userId)
  })

export const deleteSynonymGroup = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ id: idSchema })))
  .handler(async ({ data, context }) => {
    await deleteSynonymGroupAs(data.id, context.userId)
  })

/** The other words a search also looks for, for "Auch gesucht: …" */
export const fetchAlsoSearched = createServerFn()
  .validator(input(searchTextSchema))
  .handler(async ({ data: query }) => {
    const { text } = parseSearchQuery(query)
    if (!text) return []
    return alsoSearched(await new ItemRepository().searchTerms(text))
  })
