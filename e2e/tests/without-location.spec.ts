import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Items without a location (UX-007). All seed items have one, so each test
// adds its own
async function addItemWithoutLocation(page: Page, name: string) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
}

const itemLink = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true })

const filterLink = (page: Page) =>
  page.getByRole("link", { name: "Nur Items ohne Ort anzeigen" })

test.describe("Items without a location", () => {
  test("filters the item list, and the filter can be removed", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Ortlos")
    await addItemWithoutLocation(page, name)

    await page.goto("/items")
    await filterLink(page).click()

    await expect(itemLink(page, name)).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toHaveCount(0)

    await page
      .getByRole("link", { name: 'Filter "Ohne Ort" entfernen' })
      .click()
    await expect(page).toHaveURL("/items")
    await expect(filterLink(page)).toBeVisible()
  })

  test("narrows a search, and assigning a location returns to it", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Einsortieren")
    const token = name.split(" ")[1]
    await addItemWithoutLocation(page, name)

    const search = page.getByRole("searchbox", { name: "Items suchen" })
    await search.fill(token)
    await search.press("Enter")
    await expect(page.getByText(`1 Ergebnis für "${token}"`)).toBeVisible()
    await filterLink(page).click()
    await expect(page.getByText("Ohne Ort", { exact: true })).toBeVisible()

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
    await expect(page.getByText(`0 Ergebnisse für "${token}"`)).toBeVisible()
    await expect(itemLink(page, name)).toHaveCount(0)

    // Without the filter, the item is found at its new location
    await page
      .getByRole("link", { name: 'Filter "Ohne Ort" entfernen' })
      .click()
    await expect(itemLink(page, name)).toBeVisible()
    await expect(page.getByRole("main").getByRole("listitem")).toContainText(
      "Werkbank 2",
    )
  })

  test("doesn't offer assigning to visitors", async ({ page }) => {
    await page.goto("/items?q=ohne:ort")
    await expect(page.getByText("Ohne Ort", { exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: /^Ort zuweisen/ })).toHaveCount(
      0,
    )
  })
})
