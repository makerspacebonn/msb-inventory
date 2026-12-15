import { expect, test } from "@playwright/test"
import {
  activeFilters,
  itemLink,
  searchFor,
  searchQuery,
} from "../fixtures/app"
import { seededItemPage } from "../fixtures/records"

// Seed data: only "Bohrmaschine Makita" and "Akkuschrauber Bosch"
// are in the category "Elektrowerkzeug". "Lötstation Weller" is in
// "Elektronik", "Oszilloskop Rigol" in "Messtechnik".

test.describe("Search by category", () => {
  test("clicking an item's category shows all items of that category", async ({
    page,
  }) => {
    await page.goto(await seededItemPage("Bohrmaschine Makita"))

    await page.getByRole("link", { name: "Elektrowerkzeug" }).click()

    await searchQuery(page).toBe('cat:"Elektrowerkzeug"')
    await expect(
      activeFilters(page).getByText("Kategorie „Elektrowerkzeug“"),
    ).toBeVisible()
    await expect(page.getByText("2 Ergebnisse", { exact: true })).toBeVisible()
    await expect(itemLink(page, "Bohrmaschine Makita")).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toBeVisible()
    await expect(itemLink(page, "Lötstation Weller")).toHaveCount(0)
  })

  test("finds all matching categories with a wildcard, ignoring case", async ({
    page,
  }) => {
    await searchFor(page, "cat:elektro*")

    await expect(
      activeFilters(page).getByText("Kategorie „elektro*“"),
    ).toBeVisible()
    await expect(itemLink(page, "Bohrmaschine Makita")).toBeVisible()
    await expect(itemLink(page, "Lötstation Weller")).toBeVisible()
    await expect(itemLink(page, "Oszilloskop Rigol")).toHaveCount(0)
  })

  test("combines a category with search text", async ({ page }) => {
    await searchFor(page, 'cat:"Elektrowerkzeug" bosch')

    await expect(page.getByText("1 Ergebnis für „bosch“")).toBeVisible()
    await expect(
      activeFilters(page).getByText("Kategorie „Elektrowerkzeug“"),
    ).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toBeVisible()
    await expect(itemLink(page, "Bohrmaschine Makita")).toHaveCount(0)
  })

  test("removing the category filter keeps the search text", async ({
    page,
  }) => {
    await searchFor(page, 'cat:"Elektrowerkzeug" bosch')
    await expect(
      activeFilters(page).getByText("Kategorie „Elektrowerkzeug“"),
    ).toBeVisible()

    await page
      .getByRole("link", {
        name: "Filter Kategorie „Elektrowerkzeug“ entfernen",
      })
      .click()

    await searchQuery(page).toBe("bosch")
    await expect(page.getByText(/Ergebnis(se)? für „bosch“/)).toBeVisible()
    await expect(
      activeFilters(page).getByText("Kategorie „Elektrowerkzeug“"),
    ).toHaveCount(0)
  })
})
