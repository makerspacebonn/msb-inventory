import { expect, type Page, test } from "@playwright/test"
import { openDatabase } from "../fixtures/database"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Finding an item by the ID on its label (UX-048)

const _db = openDatabase()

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

    // The header search shows it first too (on the results page it shows
    // the current search, UX-070)
    await page.goto("/locations")
    const search = page.getByRole("combobox", { name: "Items suchen" })
    await search.fill(`${id}`)
    await expect(
      page
        .getByRole("listbox", { name: "Suchergebnisse" })
        .getByRole("option")
        .first(),
    ).toContainText(labelled)
  })

  test("an ID nobody has finds nothing, without an error", async ({ page }) => {
    await page.goto("/items?q=2147483000")
    await expect(page.getByText("0 Ergebnisse für „2147483000“")).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Nichts gefunden für „2147483000“." }),
    ).toBeVisible()
  })
})
