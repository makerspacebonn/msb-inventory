import type { Page } from "@playwright/test"
import { itemLink, searchFor } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueWord } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Searching the start of a word puts the names with it first (UX-081)

/** The given names in the order the search shows them */
async function shownOrder(page: Page, names: string[]): Promise<string[]> {
  const links = await page
    .getByRole("main")
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.textContent ?? ""))
  return links.flatMap((text) => names.filter((name) => text.includes(name)))
}

test("names with a word starting with the text come first, then names with it inside a word", async ({
  authenticatedPage: page,
}) => {
  const start = uniqueWord()
  // Mentioned in the description only, with the whole word: the full text
  // finds it, the name doesn't have it
  const mentioned = `Halterung ${uniqueWord()}`
  const inside = `Digital${start}meter`
  const atStart = `Digital-${start[0]?.toUpperCase()}${start.slice(1)}meter`
  await addItem({ name: mentioned, description: `Hält das ${start}` })
  await addItem({ name: inside })
  await addItem({ name: atStart })

  await searchFor(page, start)

  await expect(itemLink(page, mentioned)).toBeVisible()
  await expect(itemLink(page, inside)).toBeVisible()
  await expect(itemLink(page, atStart)).toBeVisible()
  expect(await shownOrder(page, [mentioned, inside, atStart])).toEqual([
    atStart,
    inside,
    mentioned,
  ])
})
