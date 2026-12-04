import { describe, expect, it } from "vitest"
import type { PhotoDescription } from "./photoMatch"
import {
  hasSimilarityInput,
  rankSimilarItems,
  type SimilarCandidate,
} from "./similarItems"

const description: PhotoDescription = {
  name: "Infrarot-Thermometer ANENG TH202",
  category: "Messtechnik",
  tags: ["Temperatur", "Infrarot"],
  manufacturer: "ANENG",
  model: "TH202",
}

const aCandidate = (
  overrides: Partial<SimilarCandidate> & { id: number },
): SimilarCandidate & { id: number } => ({
  category: null,
  tags: [],
  manufacturer: null,
  model: null,
  textRank: 0,
  nameSimilarity: 0,
  nameScore: 0,
  ...overrides,
})

describe("rankSimilarItems", () => {
  it.each([
    // name only: 4 × name similarity, shown from 2.4 (similarity 0.6)
    { case: "same name", nameScore: 1, shown: true },
    { case: "similar name", nameScore: 0.6, shown: true },
    { case: "loosely related name", nameScore: 0.5, shown: false },
  ])("by name only: $case → shown $shown", ({ nameScore, shown }) => {
    const result = rankSimilarItems([aCandidate({ id: 1, nameScore })], null)
    expect(result.length).toBe(shown ? 1 : 0)
  })

  it.each([
    {
      case: "same kind of item on the photo, other name",
      candidate: {
        category: "Messtechnik",
        tags: ["Infrarot"],
        textRank: 0.5,
        nameSimilarity: 0.5,
      },
      shown: true,
    },
    {
      case: "only the category in common",
      candidate: { category: "Messtechnik", nameScore: 0.2 },
      shown: false,
    },
    {
      case: "a similar name adds to a weak photo match",
      // 4 × 0.3 + 1 + 4 × 0.7 = 5
      candidate: { category: "Messtechnik", textRank: 0.3, nameScore: 0.7 },
      shown: true,
    },
  ])("with a photo: $case → shown $shown", ({ candidate, shown }) => {
    const result = rankSimilarItems(
      [aCandidate({ id: 1, ...candidate })],
      description,
    )
    expect(result.length).toBe(shown ? 1 : 0)
  })

  it("orders by score, best first, and keeps at most the limit", () => {
    const candidates = [0.6, 1, 0.8, 0.9].map((nameScore, i) =>
      aCandidate({ id: i + 1, nameScore }),
    )
    const result = rankSimilarItems(candidates, null, 3)
    expect(result.map((c) => c.id)).toEqual([2, 4, 3])
  })

  it("suggests nothing when nothing is similar", () => {
    expect(rankSimilarItems([], description)).toEqual([])
  })
})

describe("hasSimilarityInput", () => {
  it.each([
    { name: "", description: null, expected: false },
    { name: " ab ", description: null, expected: false },
    { name: "Lot", description: null, expected: true },
    { name: "", description, expected: true },
  ])("name '$name', photo $description.name → $expected", (input) => {
    expect(hasSimilarityInput(input)).toBe(input.expected)
  })
})
