import { expect, type Page, test } from "@playwright/test"
import { ItemTable } from "../../src/drizzle/schema"
import { openDatabase } from "../fixtures/database"
import { uniqueName } from "../fixtures/names"

// Finding an item by the ID on its label (UX-048)

const db = openDatabase()

async function addItem(name: string): Promise<number> {
  const [item] = await db
    .insert(ItemTable)
    .values({ name })
    .returning({ id: ItemTable.id })
  return item.id
}

const results = (page: Page) => page.getByRole("main").getByRole("listitem")

test.describe("Search by ID", () => {
  test("an item's ID finds it first; names with the number still match", async ({
    page,
  }) => {
    const labelled = uniqueName("Etikettiert")
    const id = await addItem(labelled)
    const mentioning = uniqueName(`Ersatzteil für ${id}`)
    await addItem(mentioning)

    for (const typed of [`${id}`, `ID: ${id}`, `#${id}`]) {
      await page.goto(`/items?q=${encodeURIComponent(typed)}`)
      await expect(results(page).first()).toContainText(labelled)
    }
    await page.goto(`/items?q=${id}`)
    await expect(results(page).filter({ hasText: mentioning })).toHaveCount(1)

    // The header search shows it first too
    const search = page.getByRole("searchbox", { name: "Items suchen" })
    await search.fill(`${id}`)
    await expect(
      page
        .getByRole("list", { name: "Suchergebnisse" })
        .getByRole("link")
        .first(),
    ).toContainText(labelled)
  })

  test("an ID nobody has finds nothing, without an error", async ({ page }) => {
    await page.goto("/items?q=2147483000")
    await expect(page.getByText('0 Ergebnisse für "2147483000"')).toBeVisible()
    await expect(page.getByText("Keine Items gefunden.")).toBeVisible()
  })
})
