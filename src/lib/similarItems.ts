// Similar items for a new item (UX-020): "is it one of those?". Combines the
// photo match (photoMatch.ts) on the AI description with the similarity of
// the name.
import z from "zod/v4"
import {
  type PhotoCandidate,
  type PhotoDescription,
  scorePhotoMatch,
} from "./photoMatch"

export const photoDescriptionSchema = z.object({
  name: z.string().max(200),
  category: z.string().max(200).nullable(),
  tags: z.array(z.string().max(100)).max(50),
  manufacturer: z.string().max(200).nullable(),
  model: z.string().max(200).nullable(),
})

export const similarItemsInputSchema = z.object({
  name: z.string().trim().max(200),
  /** The AI description of the new item's photo; null before the AI analysis */
  description: photoDescriptionSchema.nullable(),
})

export type SimilarItemsInput = z.infer<typeof similarItemsInputSchema>

/** A candidate with its photo signals and the similarity of its name */
export type SimilarCandidate = PhotoCandidate & {
  /** Trigram similarity of the item name to the entered name (0..1) */
  nameScore: number
}

export const SIMILAR_NAME_WEIGHT = 4

// Measured on the real inventory (backup of 2026-12-04, 377 items) with
// Gemini descriptions of 52 item photos: 26 items with a known twin (same
// kind of thing) and 26 without. With a photo, a score of 5 found the twin
// for 22/26; 14/26 items without a twin still got suggestions, mostly items
// of the same kind (two hole punchers, two SpaceMouse models). By name only,
// 0.6 similarity (2.4) found 13/26 with suggestions for 5/26.
export const MIN_SIMILAR_SCORE = { withPhoto: 5, nameOnly: 2.4 }

/** Fewer letters match too many items by chance */
export const MIN_NAME_LENGTH = 3

export function hasSimilarityInput(input: SimilarItemsInput): boolean {
  return !!input.description || input.name.trim().length >= MIN_NAME_LENGTH
}

export function scoreSimilarItem(
  candidate: SimilarCandidate,
  description: PhotoDescription | null,
): number {
  const photo = description ? scorePhotoMatch(candidate, description) : 0
  return photo + SIMILAR_NAME_WEIGHT * candidate.nameScore
}

/** The candidates similar enough to suggest, best first */
export function rankSimilarItems<T extends SimilarCandidate>(
  candidates: T[],
  description: PhotoDescription | null,
  limit = 12,
): (T & { score: number })[] {
  const min = description
    ? MIN_SIMILAR_SCORE.withPhoto
    : MIN_SIMILAR_SCORE.nameOnly
  return candidates
    .map((candidate) => ({
      ...candidate,
      score: scoreSimilarItem(candidate, description),
    }))
    .filter(({ score }) => score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
