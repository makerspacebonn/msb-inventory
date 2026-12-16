import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { createItemInApp, openMoreFilters } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Reporting a consumable as used up (UX-017), with what to reorder and
// where (STOCK-003). Each test uses its own item

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-small.jpg",
)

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
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name })

/** Reports it, saying nothing or what to get and where */
async function report(page: Page, { note = "", shop = "" } = {}) {
  await reportButton(page).click()
  const asked = dialog(page, "Nachbestellen")
  await asked.getByLabel("Notiz").fill(note)
  await asked.getByLabel("Shop-Link").fill(shop)
  await asked.getByRole("button", { name: "Melden" }).click()
  await expect(notice(page)).toBeVisible()
}

test.describe("Consumables reported as used up", () => {
  test("only consumables can be reported", async ({
    authenticatedPage: page,
  }) => {
    const path = await createItemInApp(page, uniqueName("Werkzeug"), {
      consumable: false,
    })
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
    await expect(reportButton(page)).toHaveCount(0)

    await setConsumable(page, path, true)
    await expect(reportButton(page)).toBeVisible()
  })

  test("reports it without a note, another click marks it refilled", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const path = await createItemInApp(page, uniqueName("Sekundenkleber"), {
      consumable: true,
    })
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

    await page.getByRole("button", { name: "Wieder aufgefüllt" }).click()
    await expect(reportButton(page)).toBeVisible()
    await page.reload()
    await expect(reportButton(page)).toBeVisible()
    await expect(notice(page)).toHaveCount(0)
  })

  test("says what to reorder and where, until it is refilled", async ({
    adminPage: page,
  }) => {
    const name = uniqueName("PLA")
    const path = await createItemInApp(page, name, { consumable: true })
    await report(page, {
      note: "blaues PLA, 2 Rollen",
      shop: "reichelt.de/pla-blau",
    })
    await expect(notice(page)).toContainText("Notiz: blaues PLA, 2 Rollen")
    // The shop is kept as one of the item's sources
    await expect(
      page
        .getByRole("region", { name: "Links" })
        .getByRole("link", { name: /Bezugsquelle.*reichelt\.de/ }),
    ).toHaveAttribute("href", "https://reichelt.de/pla-blau")

    const entry = page
      .getByRole("region", { name: "Zu besorgen" })
      .getByRole("listitem")
      .filter({ hasText: name })
    await page.goto("/shopping-list")
    await expect(entry).toContainText("Notiz: blaues PLA, 2 Rollen")
    await expect(
      entry.getByRole("link", { name: `${name} bei reichelt.de kaufen` }),
    ).toBeVisible()

    // Anyone logged in can change the note while it is used up
    await page.goto(path)
    await notice(page).getByRole("button", { name: "Notiz ändern" }).click()
    const edit = dialog(page, "Notiz zum Nachbestellen")
    await expect(edit.getByLabel("Notiz")).toHaveValue("blaues PLA, 2 Rollen")
    await edit.getByLabel("Notiz").fill("rotes PLA, 1 Rolle")
    await edit.getByRole("button", { name: "Speichern" }).click()
    await expect(notice(page)).toContainText("Notiz: rotes PLA, 1 Rolle")

    // The changelog keeps it
    await page.goto("/changelog")
    const change = page
      .getByTestId("changelog-entry")
      .filter({ has: page.getByText(name, { exact: true }) })
      .first()
    await change.getByRole("button", { expanded: false }).click()
    await expect(change.getByTestId("changelog-diff")).toContainText(
      "Notiz zum Nachbestellen",
    )
    // A text shows changed words: "blaues" became "rotes"
    await expect(change.getByTestId("changelog-diff")).toContainText("rotes")

    // Refilling clears the note, the shop stays
    await page.goto(path)
    await page.getByRole("button", { name: "Wieder aufgefüllt" }).click()
    await expect(notice(page)).toHaveCount(0)
    await expect(
      page.getByRole("region", { name: "Links" }).getByRole("link"),
    ).toHaveCount(1)
    await reportButton(page).click()
    await expect(dialog(page, "Nachbestellen").getByLabel("Notiz")).toHaveValue(
      "",
    )
  })

  test("refuses a shop link that isn't a web address", async ({
    authenticatedPage: page,
  }) => {
    await createItemInApp(page, uniqueName("Kabelbinder"), {
      consumable: true,
    })
    await reportButton(page).click()
    const asked = dialog(page, "Nachbestellen")
    await asked.getByLabel("Shop-Link").fill("beim Baumarkt")
    await asked.getByRole("button", { name: "Melden" }).click()
    await expect(asked.getByText("Das ist keine Web-Adresse")).toBeVisible()
    await expect(asked.getByLabel("Shop-Link")).toHaveAttribute(
      "aria-invalid",
      "true",
    )
    await asked.press("Escape")
    await expect(notice(page)).toHaveCount(0)
  })

  test("the item list can show only used-up items", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Leeres")
    await createItemInApp(page, name, { consumable: true })
    await report(page)

    await page.goto("/items")
    await (await openMoreFilters(page))
      .getByRole("link", { name: "Nur leere Items anzeigen" })
      .click()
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
    const path = await createItemInApp(page, uniqueName("Doch kein Material"), {
      consumable: true,
    })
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
