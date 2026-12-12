import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Reporting a consumable as used up (UX-017). Each test uses its own item

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-small.jpg",
)

/** Adds an item without a location and returns the path of its page */
async function addItem(page: Page, name: string, consumable: boolean) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page
    .getByRole("checkbox", { name: "Verbrauchsmaterial" })
    .setChecked(consumable)
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

async function setConsumable(page: Page, path: string, consumable: boolean) {
  await page.goto(`/items/add?itemId=${path.split("/").at(-1)}`)
  await page
    .getByRole("checkbox", { name: "Verbrauchsmaterial" })
    .setChecked(consumable)
  await page.getByRole("button", { name: "Speichern" }).click()
  await expect(page).toHaveURL(path)
}

const reportButton = (page: Page) =>
  page.getByRole("button", { name: "Nachbestellen", exact: true })
const notice = (page: Page) => page.getByRole("region", { name: "Leer" })

async function report(page: Page) {
  await reportButton(page).click()
  await expect(notice(page)).toBeVisible()
}

test.describe("Consumables reported as used up", () => {
  test("only consumables can be reported", async ({
    authenticatedPage: page,
  }) => {
    const path = await addItem(page, uniqueName("Werkzeug"), false)
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
    await expect(reportButton(page)).toHaveCount(0)

    await setConsumable(page, path, true)
    await expect(reportButton(page)).toBeVisible()
  })

  test("one click reports it, another one marks it refilled", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const path = await addItem(page, uniqueName("Sekundenkleber"), true)
    await report(page)
    await expect(notice(page)).toContainText(
      /gemeldet am \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr/,
    )
    await expect(reportButton(page)).toHaveCount(0)

    // Visitors see the report, but can't change it
    const visitor = await browser.newPage()
    await visitor.goto(new URL(path, page.url()).href)
    await expect(notice(visitor)).toBeVisible()
    await expect(notice(visitor).getByRole("button")).toHaveCount(0)
    await visitor.close()

    await notice(page)
      .getByRole("button", { name: "Wieder aufgefüllt" })
      .click()
    await expect(reportButton(page)).toBeVisible()
    await page.reload()
    await expect(reportButton(page)).toBeVisible()
    await expect(notice(page)).toHaveCount(0)
  })

  test("the item list can show only used-up items", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Leeres")
    await addItem(page, name, true)
    await report(page)

    await page.goto("/items")
    await page.getByRole("link", { name: "Nur leere Items anzeigen" }).click()
    await expect(page).toHaveURL(/q=ist%3Aleer/)

    const tile = page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name, exact: true }) })
    await expect(tile).toContainText("Leer")
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "Akkuschrauber Bosch", exact: true }),
    ).toHaveCount(0)
  })

  test("is no longer used up once it isn't a consumable", async ({
    authenticatedPage: page,
  }) => {
    const path = await addItem(page, uniqueName("Doch kein Material"), true)
    await report(page)

    await setConsumable(page, path, false)
    await expect(notice(page)).toHaveCount(0)
    await expect(reportButton(page)).toHaveCount(0)
  })

  test("the AI analysis suggests marking it as a consumable", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    const use = cropper.getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    await use.click()
    await page.getByRole("button", { name: "KI-Analyse starten" }).click()
    // The stubbed AI answer "Akkuschrauber" resembles a seeded item
    await page
      .getByRole("dialog", { name: "Ist es eins von diesen?" })
      .getByRole("button", { name: "Keins davon" })
      .click()

    const checkbox = page.getByRole("checkbox", { name: "Verbrauchsmaterial" })
    await expect(checkbox).not.toBeChecked()
    const suggestion = page.getByRole("group", {
      name: "KI-Vorschlag: Verbrauchsmaterial",
    })
    await suggestion.getByRole("button", { name: "Übernehmen" }).click()
    await expect(checkbox).toBeChecked()
    await expect(suggestion).toHaveCount(0)
  })
})
