import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { tooSmall } from "../fixtures/sizes"

// UX-035, UX-036: text and controls have at least the styleguide's sizes

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

const PHONE = { width: 375, height: 812 }
const COMPUTER = { width: 1280, height: 800 }

// Some parts appear only in the browser, e.g. the account and the QR code
async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "networkidle" })
  await expect(page.getByRole("button", { name: "Menü öffnen" })).toBeVisible()
}

for (const url of [
  "/",
  "/items",
  "/items?q=Werkzeug",
  "/items?q=tag:Werkzeug",
  "/i/1",
  "/items/add",
  "/items/add?itemId=1",
  "/items/photo",
  "/items/1/location/add",
  "/locations",
  "/locations?id=1",
  "/locations/1/edit",
  "/most-viewed",
  "/labels",
  "/printers",
  "/changelog",
  "/stats",
  "/backup",
  "/i/999999",
]) {
  test(`${url} is easy to read and to tap`, async ({ adminPage: page }) => {
    for (const size of [PHONE, COMPUTER]) {
      await page.setViewportSize(size)
      await open(page, url)
      expect(await tooSmall(page)).toEqual([])
    }
  })
}

test.describe("on a phone", () => {
  // Set in each test: logging in expects the wide header

  test("the menu", async ({ adminPage: page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/")
    await page.getByRole("button", { name: "Menü öffnen" }).click()
    await expect(page.getByRole("dialog", { name: "Menü" })).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("the results while searching", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/")
    await page.getByRole("searchbox", { name: "Items suchen" }).fill("Akku")
    await expect(
      page.getByRole("list", { name: "Suchergebnisse" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("the details of a change", async ({ adminPage: page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/changelog")
    const entry = page.getByTestId("changelog-entry").first()
    await entry.getByRole("button").first().click()
    await expect(entry.getByTestId("changelog-diff")).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("an item's form with photo, AI suggestions, links and tags", async ({
    authenticatedPage: page,
  }) => {
    test.setTimeout(25_000)
    await startNewItem(page, uniqueName("Gut lesbar"))
    await page.setViewportSize(PHONE)
    await page.getByRole("button", { name: "Link hinzufügen" }).click()

    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    const use = cropper.getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    expect(await tooSmall(page)).toEqual([])
    await use.click()

    await page.getByRole("button", { name: "KI-Analyse starten" }).click()
    const similar = page.getByRole("dialog", { name: /Ist es eins von diesen/ })
    await expect(similar).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await similar.getByRole("button", { name: "Keins davon" }).click()
    await expect(similar).toBeHidden()

    await expect(
      page.getByRole("button", { name: "Übernehmen" }).first(),
    ).toBeVisible()
    // The message covers the header for a few seconds
    await expect(page.getByText("KI-Analyse abgeschlossen")).toHaveCount(0, {
      timeout: 10_000,
    })
    expect(await tooSmall(page)).toEqual([])

    await page.getByRole("button", { name: "Tag hinzufügen" }).click()
    await expect(page.getByRole("option").first()).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })
})
