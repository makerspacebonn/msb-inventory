import fs from "node:fs"
import path from "node:path"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { askAboutImages } from "@/src/lib/aiClient"
import { getAiConfig } from "@/src/lib/aiConfig"
import {
  type AiItemDescription,
  buildItemPrompt,
  type ItemSuggestion,
  itemAnswerSchema,
  withRealNulls,
} from "@/src/lib/aiItemPrompt"
import { readImageUpload } from "@/src/lib/imageUtils"
import { input } from "@/src/lib/input"
import {
  imageMimeType,
  isImageFileName,
  MAX_ITEM_PICTURES,
} from "@/src/lib/itemPictures"
import { suggestedProperties } from "@/src/lib/itemProperties"
import { checkLink, networkLinkCheck } from "@/src/lib/linkCheck"
import { rankPhotoMatches, toPhotoDescription } from "@/src/lib/photoMatch"
import { savedFolder, serverConfig } from "@/src/lib/serverConfig"
import { buildCanonicalSpellings, suggestedTags } from "@/src/lib/tagRules"
import { takeAiRequest } from "@/src/lib/usageLimits"
import { currentVisitor } from "@/src/lib/visitor"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"
import { CategoryRepository } from "@/src/repositories/CategoryRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { PropertiesRepository } from "@/src/repositories/PropertiesRepository"
import { SearchSynonymRepository } from "@/src/repositories/SearchSynonymRepository"
import { recordSearch } from "@/src/repositories/StatsRepository"
import { TagsRepository } from "@/src/repositories/TagsRepository"

/** What the AI's tags are checked against (AI-007) */
type TagContext = {
  /** Tags the inventory uses: lowercase → spelling */
  existing: Map<string, string>
  synonymGroups: string[][]
  /** Property names in use, most used first (AI-008) */
  propertyNames: string[]
}

// Safety net for what the prompt asks: keep only tags that help the search
// (AI-007), and reuse an existing category if the AI "invented" one
function postProcess(
  data: AiItemDescription,
  categories: string[],
  { propertyNames, ...tagContext }: TagContext,
): ItemSuggestion {
  const proposed = data.kategorie_neu?.trim()
  const existing = proposed
    ? categories.find((c) => c.toLowerCase() === proposed.toLowerCase())
    : undefined
  const kategorie = existing ?? data.kategorie
  const kategorie_neu = existing ? null : proposed || null

  return {
    ...data,
    kategorie,
    kategorie_neu,
    schlagworte: suggestedTags(data.schlagworte ?? [], {
      text: `${data.bezeichnung}\n${data.beschreibung_kurz}`,
      redundant: [kategorie, kategorie_neu, data.hersteller, data.modell],
      ...tagContext,
    }),
    eigenschaften: suggestedProperties(data.eigenschaften ?? [], propertyNames),
    // Which suggested names other items have already, so new ones stand out
    knownPropertyNames: propertyNames,
  }
}

const imageInputSchema = z.object({
  pictures: z
    .array(
      z.union([
        z.object({ path: z.string().refine(isImageFileName) }),
        z.object({ upload: z.string() }),
      ]),
    )
    .min(1, "Kein Bild für die KI-Analyse angegeben")
    .max(MAX_ITEM_PICTURES),
})

export const describeImageFn = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(imageInputSchema))
  .handler(async ({ data, context }) => {
    // Pictures the item already has are read from disk
    const images = await Promise.all(
      data.pictures.map(async (picture) => {
        if ("upload" in picture) {
          await readImageUpload(picture.upload)
          return picture.upload
        }
        const file = await fs.promises.readFile(
          path.join(savedFolder("items"), picture.path),
        )
        return `data:${imageMimeType(picture.path)};base64,${file.toString("base64")}`
      }),
    )
    takeAiRequest(context.userId)
    return describeItemImages(images)
  })

/**
 * Searches the inventory with a photo: the AI describes what's on it, and
 * items are ranked by how well they match that description.
 */
export const searchByPhotoFn = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(z.object({ base64Image: z.string().startsWith("data:image/") })),
  )
  .handler(async ({ data, context }) => {
    await readImageUpload(data.base64Image)
    takeAiRequest(context.userId)
    const visitor = await currentVisitor(context.userId)
    if (visitor) await recordSearch(visitor)
    const description = toPhotoDescription(
      await describeItemImages([data.base64Image]),
    )
    const candidates = await new ItemRepository().findPhotoCandidates(
      description,
    )
    const results = rankPhotoMatches(candidates, description).map(
      ({ textRank, nameSimilarity, score, ...item }) => item,
    )
    return { description, results }
  })

/**
 * Describes the item on a photo (name, category, tags, ...), using the
 * existing categories and most common tags as vocabulary.
 */
async function describeItemImages(images: string[]) {
  const [categories, allTags, synonymGroups, propertyNames] = await Promise.all(
    [
      new CategoryRepository().findAllNames(),
      new TagsRepository().findAllByUsage(),
      new SearchSynonymRepository().wordGroups(),
      new PropertiesRepository().findNamesByUsage(),
    ],
  )
  const topTags = allTags.slice(0, TAG_VOCABULARY_SIZE)
  const description = await askAboutImages({
    config: getAiConfig(),
    prompt: buildItemPrompt({
      categories,
      topTags,
      propertyNames: propertyNames.slice(0, PROPERTY_VOCABULARY_SIZE),
      pictureCount: images.length,
    }),
    images,
    answer: itemAnswerSchema(categories),
  })
  return postProcess(withRealNulls(description), categories, {
    // The list is most used first, so that spelling wins
    existing: buildCanonicalSpellings(allTags),
    synonymGroups,
    propertyNames,
  })
}

/** The most used property names, shown to the AI to reuse (AI-008) */
const PROPERTY_VOCABULARY_SIZE = 100

/** The most used tags, shown to the AI to reuse (AI-007) */
const TAG_VOCABULARY_SIZE = 150

/** Most links the AI suggests at once; more are left unchecked */
const MAX_CHECKED_LINKS = 10

/**
 * Checks whether the links the AI suggested exist (AI-005). Called after
 * the analysis, so a slow site doesn't hold up the other suggestions
 */
export const checkSuggestedLinks = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.array(z.string().max(2000)).max(MAX_CHECKED_LINKS)))
  .handler(async ({ data: links }) => {
    const deps = networkLinkCheck(serverConfig().linkCheckAllowedHosts)
    return Promise.all(
      links.map(async (url) => ({ url, status: await checkLink(url, deps) })),
    )
  })
