// Looks up a product barcode (UX-050) in UPCitemdb's free API: no key,
// 100 lookups a day per server. Checked 2026-12-14: unknown codes answer
// 200 with no items, invalid ones 400 INVALID_UPC, too many 429 TOO_FAST.
// The data comes from shops and can be wrong; the AI weighs it
import z from "zod/v4"

/** UPCitemdb's free endpoint; PRODUCT_LOOKUP_URL points e2e at a fake */
export const DEFAULT_PRODUCT_LOOKUP_URL =
  "https://api.upcitemdb.com/prod/trial/lookup"

const TIMEOUT_MS = 10_000
/** Shop titles passed on; they often name the model more exactly */
const MAX_OFFER_TITLES = 3

const text = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null)

const answerSchema = z.object({
  code: z.string(),
  items: z
    .array(
      z.object({
        title: text,
        brand: text,
        model: text,
        description: text,
        category: text,
        offers: z
          .array(z.object({ title: text }))
          .nullish()
          .transform((offers) => offers ?? []),
      }),
    )
    .nullish()
    .transform((items) => items ?? []),
})

export type ProductInfo = {
  ean: string
  title: string | null
  brand: string | null
  model: string | null
  description: string | null
  category: string | null
  /** How shops name it */
  offerTitles: string[]
}

/** The network call, injected in tests */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export type ProductLookup =
  | { kind: "found"; product: ProductInfo }
  | { kind: "unknown" }
  /** The day's lookups are used up, or too many at once */
  | { kind: "busy" }
  | { kind: "failed" }

export async function lookupProduct(
  ean: string,
  {
    url = DEFAULT_PRODUCT_LOOKUP_URL,
    fetch: send = fetch,
  }: { url?: string; fetch?: Fetch } = {},
): Promise<ProductLookup> {
  let response: Response
  try {
    response = await send(`${url}?upc=${encodeURIComponent(ean)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return { kind: "failed" }
  }
  if (response.status === 429) return { kind: "busy" }
  // A valid EAN that UPCitemdb doesn't take is as good as unknown
  if (response.status === 400) return { kind: "unknown" }
  if (!response.ok) return { kind: "failed" }

  const parsed = answerSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success || parsed.data.code !== "OK") return { kind: "failed" }
  const item = parsed.data.items[0]
  if (!item || !(item.title || item.brand)) return { kind: "unknown" }
  return {
    kind: "found",
    product: {
      ean,
      title: item.title,
      brand: item.brand,
      // Some entries repeat the EAN as model
      model: item.model === ean ? null : item.model,
      description: item.description,
      category: item.category,
      offerTitles: [
        ...new Set(item.offers.map((o) => o.title).filter((t) => t !== null)),
      ].slice(0, MAX_OFFER_TITLES),
    },
  }
}
