import { expect, type Page } from "@playwright/test"
import { startNewItem } from "./auth.fixture"

// Steps through the app that many tests take (TEST-002)

/**
 * Creates an item through the form, without a location, and returns the
 * path of its page, "/i/123"
 */
export async function createItemInApp(
  page: Page,
  name: string,
  { consumable }: { consumable?: boolean } = {},
): Promise<string> {
  await startNewItem(page, name)
  if (consumable !== undefined) {
    await page
      .getByRole("checkbox", { name: "Verbrauchsmaterial" })
      .setChecked(consumable)
  }
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

/** The id in the path of an item's page */
export const idOf = (path: string) => Number(path.split("/").at(-1))

/** The search's text as the address has it */
export const searchQuery = (page: Page) =>
  expect.poll(() => new URL(page.url()).searchParams.get("q"))

/** Searches from the item list with the header's search field */
export async function searchFor(page: Page, query: string) {
  // The home page has a search of its own instead (UX-058)
  await page.goto("/items")
  const search = page.getByRole("combobox", { name: "Items suchen" })
  await search.fill(query)
  await search.press("Enter")
  await searchQuery(page).toBe(query)
}

/** An item's link in the page's main part, by its exact name */
export const itemLink = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true })

/** Opens the site menu (on phones, and "Mehr" things on computers) */
export async function openMenu(page: Page) {
  await page.getByRole("button", { name: "Menü öffnen" }).click()
  const menu = page.getByRole("dialog", { name: "Menü" })
  await expect(menu).toBeVisible()
  return menu
}

/** The active filters above the search results (UX-073) */
export const activeFilters = (page: Page) =>
  page.getByRole("list", { name: "Aktive Filter" })

/** Opens "Mehr…" above the search results: states, categories, all tags */
export async function openMoreFilters(page: Page) {
  await page
    .getByRole("navigation", { name: "Eingrenzen" })
    .getByRole("button", { name: "Mehr…" })
    .click()
  const dialog = page.getByRole("dialog", { name: "Eingrenzen" })
  await expect(dialog).toBeVisible()
  return dialog
}
