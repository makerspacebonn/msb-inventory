import z from "zod/v4"
import { MAX_LINE_LENGTH } from "./textLimits"

/**
 * Most items a search returns when it only filters, e.g. by category. Browsing
 * by filters should show everything, so it's well above the inventory's size
 * (379 items in December 2026)
 */
export const MAX_FILTER_RESULTS = 1000

/** Most items a search for text returns, best matches first */
export const TEXT_SEARCH_LIMIT = 100

const MAX_PAGE_SIZE = 100

/** Which part of a long list to load */
export const pageSchema = (defaultSize: number) =>
  z.object({
    page: z.number().int().min(1).max(1_000_000),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).default(defaultSize),
  })

/** What someone searches for; the end of an overlong text is ignored */
export const searchTextSchema = z
  .string()
  .transform((text) => text.slice(0, MAX_LINE_LENGTH))
