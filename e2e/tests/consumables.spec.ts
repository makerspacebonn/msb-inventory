import type { Page } from "@playwright/test"
import { openMoreFilters } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Consumables can be told apart (UX-082): a label on the item page, in
// results and lists, and a search filter. Each test adds its own items

const tileOf = (page: Page, name: string) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) })

test.describe("Consumables", () => {
  test("visitors see the label on the item page, tools have none", async ({
    page,
  }) => {
    const glue = await addItem({
      name: uniqueName("Holzleim"),
      consumable: true,
    })
    const drill = await addItem({ name: uniqueName("Bohrmaschine") })

    await page.goto(`/i/${glue}`)
    await expect(
      page.getByRole("heading", { level: 1 }).locator(".."),
    ).toContainText("Verbrauchsmaterial")

    await page.goto(`/i/${drill}`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.getByText("Verbrauchsmaterial")).toHaveCount(0)
  })

  test("results mark consumables, next to their state", async ({
    authenticatedPage: page,
  }) => {
    const word = uniqueName("Klebeband")
    const tape = `${word} rot`
    const usedUp = `${word} blau`
    const tool = `${word} Abroller`
    await addItem({ name: tape, consumable: true })
    await addItem({ name: usedUp, consumable: true, usedUpSince: new Date() })
    await addItem({ name: tool })

    await page.goto(`/items?q=${encodeURIComponent(word)}`)
    await expect(tileOf(page, tape)).toContainText("Verbrauch")
    await expect(tileOf(page, usedUp)).toContainText("Verbrauch")
    await expect(tileOf(page, usedUp)).toContainText("Leer")
    await expect(tileOf(page, tool)).toBeVisible()
    await expect(tileOf(page, tool)).not.toContainText("Verbrauch")
  })

  test("the search can show only consumables", async ({
    authenticatedPage: page,
  }) => {
    const word = uniqueName("Schleifpapier")
    const paper = `${word} K120`
    const block = `${word} Klotz`
    await addItem({ name: paper, consumable: true })
    await addItem({ name: block })

    await page.goto("/items")
    await (await openMoreFilters(page))
      .getByRole("link", { name: "Nur Verbrauchsmaterial anzeigen" })
      .click()
    await expect(page).toHaveURL(/q=ist%3Averbrauch/)

    await page.goto(`/items?q=${encodeURIComponent(`ist:verbrauch ${word}`)}`)
    await expect(tileOf(page, paper)).toBeVisible()
    await expect(tileOf(page, block)).toHaveCount(0)
  })
})
