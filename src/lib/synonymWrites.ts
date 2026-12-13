import type { SearchSynonym } from "@/src/app/types"
import { AppError } from "@/src/lib/errors"
import { synonymWordsSchema, wordsInOtherGroups } from "@/src/lib/synonyms"
import { SearchSynonymRepository } from "@/src/repositories/SearchSynonymRepository"
import { tracked } from "@/src/repositories/tracked"

// Changing the words that mean the same in a search (UX-062), the same for
// the settings page and AI assistants. Admins only: the callers check it.
// Server only

/** The tidied words, or a refusal that says what is wrong */
async function checkedWords(
  value: string | string[],
  exceptGroup?: number,
): Promise<string[]> {
  const parsed = synonymWordsSchema.safeParse(value)
  if (!parsed.success) {
    throw new AppError(
      "INVALID_INPUT",
      parsed.error.issues[0]?.message ?? "Ungültige Wörter",
    )
  }
  const others = (await new SearchSynonymRepository().list())
    .filter(({ id }) => id !== exceptGroup)
    .map(({ words }) => words)
  const taken = wordsInOtherGroups(parsed.data, others)
  if (taken.length > 0) {
    throw new AppError(
      "INVALID_INPUT",
      `Schon in einer anderen Gruppe: ${taken.join(", ")}`,
    )
  }
  return parsed.data
}

export async function createSynonymGroupAs(
  words: string | string[],
  userId: string | null,
): Promise<SearchSynonym> {
  return tracked("searchSynonym", userId).create({
    words: await checkedWords(words),
  })
}

export async function updateSynonymGroupAs(
  id: number,
  words: string | string[],
  userId: string | null,
): Promise<SearchSynonym> {
  const checked = await checkedWords(words, id)
  return tracked("searchSynonym", userId).update(id, () => ({
    words: checked,
  }))
}

export async function deleteSynonymGroupAs(
  id: number,
  userId: string | null,
): Promise<void> {
  await tracked("searchSynonym", userId).delete(id)
}
