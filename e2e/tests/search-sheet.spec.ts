import type { Page } from "@playwright/test"
import { searchQuery } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { COMPUTER, PHONE } from "../fixtures/devices"
import { uniqueName } from "../fixtures/names"
import { addItem, addLocation } from "../fixtures/records"

// The search on a phone opens as a full screen of its own (UX-071)

const sheet = (page: Page) => page.getByRole("dialog", { name: "Suche" })
const field = (page: Page) =>
  page.getByRole("combobox", { name: "Items suchen" })

/** An item in a place two levels deep, with a word only it has */
async function aPlacedItem() {
  // Starts with a letter: a word like "5342e5" reads as a number in the URL
  const word = `w${uniqueName("Suchblatt").split(" ")[1] ?? ""}`
  const room = await addLocation(uniqueName("Raum"))
  const box = await addLocation("Box 7", room)
  const name = `Lötkolben ${word}`
  await addItem({ name, locationId: box })
  return { word, name }
}

test.describe("Search on a phone", () => {
  // Each test sets the size itself, after the login check, which looks for
  // the name in the wide header

  test("opens full screen, shows where things are, and leads to all results", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(PHONE)
    const { word, name } = await aPlacedItem()
    await page.goto("/locations")

    await field(page).click()
    await expect(sheet(page)).toBeVisible()
    await field(page).fill(word)

    const result = sheet(page)
      .getByRole("listbox", { name: "Suchergebnisse" })
      .getByRole("option", { name: new RegExp(name) })
    await expect(result).toContainText(/Raum .* › Box 7/)
    await expect(sheet(page).getByRole("status")).toHaveText("1 Ergebnis")

    await sheet(page).getByRole("link", { name: "1 Ergebnis anzeigen" }).click()
    await searchQuery(page).toBe(word)
    await expect(sheet(page)).toHaveCount(0)

    // The full-screen search was replaced, so back leads to the page before
    await page.goBack()
    await expect(page).toHaveURL("/locations")
    await expect(sheet(page)).toHaveCount(0)
  })

  test("closes with Abbrechen and with the back button", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto("/locations")

    await field(page).click()
    await expect(sheet(page)).toBeVisible()
    await sheet(page).getByRole("button", { name: "Abbrechen" }).click()
    await expect(sheet(page)).toHaveCount(0)
    await expect(page).toHaveURL("/locations")

    await field(page).click()
    await expect(sheet(page)).toBeVisible()
    await page.goBack()
    await expect(sheet(page)).toHaveCount(0)
    await expect(page).toHaveURL("/locations")
  })

  test("offers scanning a label before anything is typed", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto("/")
    await field(page).click()

    await sheet(page).getByRole("button", { name: "Etikett scannen" }).click()
    await expect(
      sheet(page).getByRole("heading", { name: "Etikett scannen" }),
    ).toBeVisible()
    await sheet(page).getByRole("button", { name: "Zurück" }).click()
    // Visitors' searches are not kept on the device
    await expect(sheet(page).getByText("Zuletzt gesucht")).toHaveCount(0)
  })

  test("keeps the last searches of members on this device", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(PHONE)
    const { word } = await aPlacedItem()
    await page.goto("/locations")
    await field(page).click()
    await field(page).fill(word)
    await field(page).press("Enter")
    await searchQuery(page).toBe(word)

    await page.goto("/locations")
    await field(page).click()
    const recent = sheet(page).getByRole("region", { name: "Zuletzt gesucht" })
    await recent.getByRole("button", { name: word, exact: true }).click()
    await searchQuery(page).toBe(word)

    await page.goto("/locations")
    await field(page).click()
    await recent
      .getByRole("button", {
        name: `„${word}“ aus „Zuletzt gesucht“ entfernen`,
      })
      .click()
    await expect(
      recent.getByRole("button", { name: word, exact: true }),
    ).toHaveCount(0)
  })
})

test.describe("Search on a computer", () => {
  test.use({ viewport: COMPUTER })

  test("stays below the field and works with the arrow keys", async ({
    authenticatedPage: page,
  }) => {
    const { word, name } = await aPlacedItem()
    await page.goto("/locations")

    await field(page).fill(word)
    await expect(
      page.getByRole("option", { name: new RegExp(name) }),
    ).toBeVisible()
    await expect(sheet(page)).toHaveCount(0)

    await field(page).press("ArrowDown")
    await expect(field(page)).toHaveAttribute("aria-activedescendant", /.+/)
    await field(page).press("Enter")
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
  })
})
