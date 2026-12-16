import type { Page } from "@playwright/test"
import { openMenu } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// The shopping list (STOCK-002). Each test adds its own used-up items and
// looks only at their rows, as other tests add used-up items too

const usedUp = (name: string, links: { url: string; type: string }[] = []) =>
  addItem({
    name,
    consumable: true,
    usedUpSince: new Date("2026-12-01T10:00:00Z"),
    links: links.map((link) => ({ ...link, name: "" })),
  })

const part = (page: Page, title: "Zu besorgen" | "Bestellt") =>
  page.getByRole("region", { name: title })
const row = (page: Page, title: "Zu besorgen" | "Bestellt", name: string) =>
  part(page, title).getByRole("listitem").filter({ hasText: name })

test.describe("Shopping list", () => {
  test("shows a used-up item with where it was bought", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Sekundenkleber")
    const unknown = uniqueName("Lötzinn")
    await usedUp(name, [
      { url: "https://www.reichelt.de/kleber-p1.html", type: "shop" },
      { url: "https://example.com/anleitung", type: "manual" },
    ])
    await usedUp(unknown)

    await page.goto("/")
    await (await openMenu(page))
      .getByRole("link", { name: "Einkaufsliste" })
      .click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Einkaufsliste" }),
    ).toBeVisible()

    const entry = row(page, "Zu besorgen", name)
    await expect(entry).toContainText("Leer seit 01.12.")
    const shop = entry.getByRole("link", {
      name: `${name} bei reichelt.de kaufen`,
    })
    await expect(shop).toHaveAttribute(
      "href",
      "https://www.reichelt.de/kleber-p1.html",
    )
    await expect(entry.getByRole("link", { name: /example\.com/ })).toHaveCount(
      0,
    )
    await expect(
      row(page, "Zu besorgen", unknown).getByRole("link", {
        name: `Bezugsquelle eintragen für ${unknown}`,
      }),
    ).toBeVisible()
  })

  test("adds where an item is bought, and comes back to the list", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Isolierband")
    await usedUp(name)
    await page.goto("/shopping-list")

    await page
      .getByRole("link", { name: `Bezugsquelle eintragen für ${name}` })
      .click()
    await page.getByRole("button", { name: "Link hinzufügen" }).click()
    const card = page.getByRole("listitem").filter({ hasText: "Link 1" })
    await card.getByLabel("Art").selectOption({ label: "Bezugsquelle" })
    await card
      .getByLabel("Adresse", { exact: true })
      .fill("https://www.conrad.de/isolierband.html")
    await page.getByRole("button", { name: "Speichern" }).click()

    await expect(page).toHaveURL("/shopping-list")
    await expect(
      row(page, "Zu besorgen", name).getByRole("link", {
        name: `${name} bei conrad.de kaufen`,
      }),
    ).toBeVisible()
  })

  test("the home page leads members to it", async ({
    authenticatedPage: page,
  }) => {
    await usedUp(uniqueName("Klebeband"))
    await page.goto("/")
    await page
      .getByRole("region", { name: "Fehlt oder ist leer", exact: true })
      .getByRole("link", { name: /^Einkaufsliste \(\d+\)$/ })
      .click()
    await expect(page).toHaveURL("/shopping-list")
  })

  test("ticks an item off as ordered, and takes that back", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Filament")
    await usedUp(name)
    await page.goto("/shopping-list")

    await row(page, "Zu besorgen", name)
      .getByRole("button", { name: "Bestellt", exact: true })
      .click()

    const ordered = row(page, "Bestellt", name)
    await expect(ordered).toContainText(/Bestellt von .+, \d\d\.\d\d\./)
    await expect(row(page, "Zu besorgen", name)).toHaveCount(0)

    await ordered.getByRole("button", { name: "Doch nicht bestellt" }).click()
    await expect(row(page, "Zu besorgen", name)).toBeVisible()
    await expect(row(page, "Bestellt", name)).toHaveCount(0)
  })

  test("marks a bought item as refilled, which can be undone", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Schrumpfschlauch")
    await usedUp(name)
    await page.goto("/shopping-list")
    await row(page, "Zu besorgen", name)
      .getByRole("button", { name: "Bestellt", exact: true })
      .click()

    await row(page, "Bestellt", name)
      .getByRole("button", { name: "Aufgefüllt" })
      .click()
    await expect(page.getByText(`„${name}“ ist aufgefüllt`)).toBeVisible()
    await expect(row(page, "Bestellt", name)).toHaveCount(0)
    await expect(row(page, "Zu besorgen", name)).toHaveCount(0)

    // Undo brings it back as it was: still ordered, and empty since before
    await page.getByRole("button", { name: "Rückgängig" }).click()
    const back = row(page, "Bestellt", name)
    await expect(back).toContainText("Leer seit 01.12.")
    await expect(back).toContainText(/Bestellt von .+/)
  })

  test("is only for members", async ({ page }) => {
    await page.goto("/shopping-list")
    await expect(
      page.getByRole("heading", { name: "Dafür musst du angemeldet sein." }),
    ).toBeVisible()
    await expect(page.getByRole("region", { name: "Zu besorgen" })).toHaveCount(
      0,
    )
  })
})
