import { z } from "zod/v4"
import { MAX_LINE_LENGTH } from "./textLimits"

// Words that mean the same in a search (UX-062): Schraubendreher and
// Schraubenzieher. A group is a list of words or short phrases; a search
// for one of them also finds items that only use another

/** More would make every search containing one of the words slow */
export const MAX_GROUP_WORDS = 20

const sameWord = (word: string) => word.toLocaleLowerCase("de")
const tidy = (word: string) => word.trim().replace(/\s+/g, " ")

/**
 * The words of a group, as written in one line ("Schieblehre, Messschieber")
 * or as a list: tidied, each once (regardless of case), at least two
 */
export const synonymWordsSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => {
    const words = (Array.isArray(value) ? value : value.split(/[,\n]/))
      .map(tidy)
      .filter(Boolean)
    const seen = new Set<string>()
    return words.filter((word) => {
      const key = sameWord(word)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  })
  .pipe(
    z
      .array(
        z
          .string()
          .max(MAX_LINE_LENGTH, `Höchstens ${MAX_LINE_LENGTH} Zeichen je Wort`),
      )
      .min(2, "Mindestens zwei verschiedene Wörter, durch Komma getrennt")
      .max(MAX_GROUP_WORDS, `Höchstens ${MAX_GROUP_WORDS} Wörter`),
  )

/**
 * The words of `words` that another group already has: a word may be in one
 * group only, so a search widens to one list of words
 */
export function wordsInOtherGroups(
  words: readonly string[],
  others: readonly (readonly string[])[],
): string[] {
  const taken = new Set(others.flat().map(sameWord))
  return words.filter((word) => taken.has(sameWord(word)))
}

/** One part of a search text and the words that mean the same */
export type SearchTerm = { text: string; alternatives: string[] }

/**
 * The search text in parts: a word or phrase of a group becomes one part
 * with the group's other words; every other word is a part of its own.
 * Phrases are matched as whole words, the longest first
 */
export function expandSearchText(
  text: string,
  groups: readonly (readonly string[])[],
): SearchTerm[] {
  const tokens = text.split(/\s+/).filter(Boolean)
  const phrases = groups
    .flatMap((group) =>
      group.map((word) => ({
        tokens: word.split(" ").map(sameWord),
        others: group.filter((other) => other !== word),
      })),
    )
    .sort((a, b) => b.tokens.length - a.tokens.length)

  const terms: SearchTerm[] = []
  let at = 0
  while (at < tokens.length) {
    const phrase = phrases.find(({ tokens: words }) =>
      words.every((word, offset) => {
        const token = tokens[at + offset]
        return token !== undefined && sameWord(token) === word
      }),
    )
    const length = phrase?.tokens.length ?? 1
    terms.push({
      text: tokens.slice(at, at + length).join(" "),
      alternatives: phrase?.others ?? [],
    })
    at += length
  }
  return terms
}

/** Whether any part of the search has synonyms */
export const hasSynonyms = (terms: readonly SearchTerm[]): boolean =>
  terms.some(({ alternatives }) => alternatives.length > 0)

/** The other words a search looks for, for "Auch gesucht: …" */
export const alsoSearched = (terms: readonly SearchTerm[]): string[] =>
  terms.flatMap(({ alternatives }) => alternatives)
