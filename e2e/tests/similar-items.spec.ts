import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// UX-020. Seed data: "Akkuschrauber Bosch" in Schublade 2. The stubbed AI
// answer (docker-compose.e2e.yml) recognizes every photo as an
// "Akkuschrauber" by Bosch, so a photo always resembles that item.
const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Ist es eins von diesen?" })

const similarItems = (page: Page) =>
  dialog(page).getByRole("list", { name: "Ähnliche Items" })

async function startItem(page: Page, name: string) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
}

test.describe("Similar items when adding an item", () => {
  test("shows existing items with a similar name, which open the item", async ({
    authenticatedPage: page,
  }) => {
    await startItem(page, "Akkuschrauber")
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()

    const existing = similarItems(page).getByRole("link", {
      name: /Akkuschrauber Bosch/,
    })
    await expect(existing).toContainText("Schublade 2")
    await existing.click()

    await expect(page).toHaveURL(/\/i\/5$/)
    await expect(
      page.getByRole("heading", { level: 1, name: "Akkuschrauber Bosch" }),
    ).toBeVisible()
  })

  test("creates the new item anyway after 'Keins davon'", async ({
    authenticatedPage: page,
  }) => {
    // Not uniqueName(): a random token would make the name too unlike
    const name = "Akkuschrauber Makita"
    await startItem(page, name)
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await expect(similarItems(page)).toContainText("Akkuschrauber Bosch")
    await dialog(page).getByRole("button", { name: "Keins davon" }).click()

    await expect(
      page.getByRole("heading", { name: `Ort auswählen für ${name}` }),
    ).toBeVisible()
    // The same items aren't shown a second time
    await page.getByRole("button", { name: "Ohne Ort speichern" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible()
  })

  test("shows items like the one on the photo after the AI analysis", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    // A photo chosen before the page has started would be lost
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    const use = cropper.getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    await use.click()

    await page.getByRole("button", { name: "KI-Analyse starten" }).click()

    await expect(similarItems(page)).toContainText("Akkuschrauber Bosch")
    // Unrelated items aren't suggested
    await expect(
      similarItems(page).getByRole("link", { name: /Filament PLA Schwarz/ }),
    ).toHaveCount(0)
    await dialog(page).getByRole("button", { name: "Keins davon" }).click()
    await expect(dialog(page)).toBeHidden()
  })

  test("doesn't ask when nothing similar exists", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Quarzuhrwerk")
    await startItem(page, name)
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()

    await expect(
      page.getByRole("heading", { name: `Ort auswählen für ${name}` }),
    ).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
  })
})
