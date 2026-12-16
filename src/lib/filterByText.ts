// Narrowing a place's items by typing (UX-078)

/** From this many items a place offers to narrow them */
export const FILTER_FROM = 10

/**
 * The entries whose name or description holds every typed word, ignoring
 * case and accents; all of them while nothing is typed
 */
export function filterByText<
  T extends { name: string; description?: string | null },
>(list: readonly T[], typed: string): readonly T[] {
  const words = fold(typed).split(/\s+/).filter(Boolean)
  if (words.length === 0) return list
  return list.filter(({ name, description }) => {
    const text = fold(`${name} ${description ?? ""}`)
    return words.every((word) => text.includes(word))
  })
}

/** Lower case without accents: "Lötkolben" → "lotkolben" */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("de")
