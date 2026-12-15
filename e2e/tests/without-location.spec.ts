import type { Page } from "@playwright/test"
import { activeFilters, itemLink, openMoreFilters } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Items without a location (UX-007). All seed items have one, so each test
// adds its own

/** The filter, in "Mehr…" above the list (UX-073) */
const filterLink = async (page: Page) =>
  (await openMoreFilters(page)).getByRole("link", {
    name: "Nur Items ohne Ort anzeigen",
  })

test.describe("Items without a location", () => {
  test("filters the item list, and the filter can be removed", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Ortlos")
    await addItem(name)

    await page.goto("/items")
    await (await filterLink(page)).click()

    await expect(itemLink(page, name)).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toHaveCount(0)

    await page.getByRole("link", { name: "Filter Ohne Ort entfernen" }).click()
    await expect(page).toHaveURL("/items")
    await expect(await filterLink(page)).toBeVisible()
  })

  test("narrows a search, and assigning a location returns to it", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Einsortieren")
    const token = defined(name.split(" ")[1], "the name's unique word")
    await addItem(name)

    const search = page.getByRole("combobox", { name: "Items suchen" })
    await search.fill(token)
    await search.press("Enter")
    await expect(page.getByText(`1 Ergebnis für „${token}“`)).toBeVisible()
    await (await filterLink(page)).click()
    await expect(activeFilters(page).getByText("Ohne Ort")).toBeVisible()

    const assign = page.getByRole("link", { name: `Ort zuweisen für ${name}` })
    await assign.click()
    const picker = page.getByRole("heading", {
      name: `Ort auswählen für ${name}`,
    })
    await expect(picker).toBeVisible()

    // Cancelling goes back to the same list
    await page.getByRole("button", { name: "Abbrechen" }).click()
    await assign.click()
    await expect(picker).toBeVisible()

    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()
    await expect(
      page.getByRole("heading", { level: 2, name: "Werkbank 2", exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Hier ablegen" }).click()

    await expect(
      page.getByText(`"${name}" liegt jetzt in "Werkbank 2"`),
    ).toBeVisible()
    await expect(page.getByText(`0 Ergebnisse für „${token}“`)).toBeVisible()
    await expect(itemLink(page, name)).toHaveCount(0)

    // Without the filter, the item is found at its new location
    await page.getByRole("link", { name: "Filter Ohne Ort entfernen" }).click()
    await expect(itemLink(page, name)).toBeVisible()
    await expect(page.getByRole("main").getByRole("listitem")).toContainText(
      "Werkbank 2",
    )
  })

  test("doesn't offer assigning to visitors", async ({ page }) => {
    await page.goto("/items?q=ohne:ort")
    await expect(activeFilters(page).getByText("Ohne Ort")).toBeVisible()
    await expect(page.getByRole("link", { name: /^Ort zuweisen/ })).toHaveCount(
      0,
    )
  })
})
