import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { createItemInApp, openMenu } from "../fixtures/app"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { COMPUTER, PHONE } from "../fixtures/devices"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { seededItem, seededItemPage, seededLocation } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// UX-035, UX-036: text and controls have at least the styleguide's sizes

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

// Some parts appear only in the browser, e.g. the account and the QR code
async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "networkidle" })
  await expect(page.getByRole("button", { name: "Menü öffnen" })).toBeVisible()
}

// {item} and {location} stand for a seeded item and location
const ITEM = "Bohrmaschine Makita"
const LOCATION = "Werkstatt"

const withSeed = async (url: string) =>
  url
    .replace("{item}", String(await seededItem(ITEM)))
    .replace("{location}", String(await seededLocation(LOCATION)))

for (const url of [
  "/",
  "/items",
  "/items?q=Werkzeug",
  "/items?q=tag:Werkzeug",
  "/i/{item}",
  "/items/add",
  "/items/add?itemId={item}",
  "/items/photo",
  "/items/{item}/location/add",
  "/locations",
  "/locations?id={location}",
  "/locations/{location}/edit",
  "/most-viewed",
  "/labels",
  "/printers",
  "/changelog",
  "/stats",
  "/backup",
  "/settings",
  "/ai-access",
  "/i/999999",
]) {
  test(`${url} is easy to read and to tap`, async ({ adminPage: page }) => {
    for (const size of [PHONE, COMPUTER]) {
      await page.setViewportSize(size)
      await open(page, await withSeed(url))
      expect(await tooSmall(page)).toEqual([])
    }
  })
}

test.describe("on a phone", () => {
  // Set in each test: logging in expects the wide header

  test("the menu", async ({ adminPage: page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/")
    await openMenu(page)
    expect(await tooSmall(page)).toEqual([])
  })

  test("the results while searching", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/")
    await page.getByRole("combobox", { name: "Items suchen" }).fill("Akku")
    await expect(
      page.getByRole("listbox", { name: "Suchergebnisse" }),
    ).toBeVisible()
    // The results lie over the page; how many there are depends on what
    // other tests added, so only the search itself is measured
    expect(await tooSmall(page, "search")).toEqual([])
  })

  test("the details of a change", async ({ adminPage: page }) => {
    await page.setViewportSize(PHONE)
    await open(page, "/changelog")
    const entry = page.getByTestId("changelog-entry").first()
    await entry.getByRole("button").first().click()
    await expect(entry.getByTestId("changelog-diff")).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("an item's page for members, with its menu (UX-044)", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(PHONE)
    await open(page, await seededItemPage("Lötstation Weller"))
    expect(await tooSmall(page)).toEqual([])
    await page.getByRole("button", { name: "Mehr", exact: true }).click()
    await expect(page.getByRole("dialog", { name: "Mehr" })).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Nicht da", exact: true }).click()
    await expect(
      page.getByRole("dialog", { name: "Nicht in Werkbank 1?" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("an item's page for visitors (UX-047)", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await open(page, await seededItemPage("Lötstation Weller"))
    await expect(page.getByText("Melde dich an")).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("long item and group names (UX-039)", async ({
    authenticatedPage: page,
  }) => {
    test.setTimeout(25_000)
    // Long words without spaces can't wrap on their own
    const long = "Donaudampfschifffahrtsgesellschaftskapitänsmützenhalterung"
    const item = uniqueName(`${long} Lötstationsnetzteil`)
    const other = uniqueName(`${long} Ersatzspitze`)
    const group = uniqueName(`${long} Werkzeuggruppe`)
    const dialog = page.getByRole("dialog", { name: "Zu Gruppe hinzufügen" })

    await createItemInApp(page, other)
    await startNewItem(page, item)
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    // Its name resembles the first one's
    await page
      .getByRole("dialog", { name: "Ist es eins von diesen?" })
      .getByRole("button", { name: "Keins davon" })
      .click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
    const itemPath = new URL(page.url()).pathname
    await page.setViewportSize(PHONE)

    await chooseMore(page, "Zu Gruppe hinzufügen")
    await dialog.getByLabel("Name der Gruppe").fill(group)
    expect(await tooSmall(page)).toEqual([])
    await dialog
      .getByRole("button", { name: "Als neue Gruppe anlegen" })
      .click()
    await expect(dialog).toBeHidden()

    await page.goto(`/items?q=${encodeURIComponent(other)}`)
    await page
      .getByRole("main")
      .getByRole("link", { name: other, exact: true })
      .click()
    await chooseMore(page, "Zu Gruppe hinzufügen")
    await dialog.getByLabel("Name der Gruppe").fill(group.slice(0, 20))
    await expect(
      dialog.getByRole("list", { name: "Vorhandene Gruppen" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await dialog
      .getByRole("list", { name: "Vorhandene Gruppen" })
      .getByRole("button", { name: new RegExp(group) })
      .click()
    await expect(dialog).toBeHidden()

    await open(page, itemPath)
    await expect(
      page.getByRole("link", { name: new RegExp(`„${group}“`) }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])

    await open(page, `/items?q=${encodeURIComponent(item)}`)
    // Both items match: their names share the long word
    const groups = page.getByRole("list", { name: "Gruppen" })
    await expect(groups).toHaveCount(2)
    expect(await tooSmall(page)).toEqual([])

    await groups.first().getByRole("link").click()
    await expect(
      page.getByRole("heading", { level: 1, name: group }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.getByRole("button", { name: "Bearbeiten" }).click()
    await expect(
      page.getByRole("dialog", { name: "Gruppe bearbeiten" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.keyboard.press("Escape")
    await page
      .getByRole("button", { name: `${item} aus der Gruppe entfernen` })
      .click()
    await expect(
      page.getByRole("dialog", { name: "Aus der Gruppe entfernen?" }),
    ).toBeVisible()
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
