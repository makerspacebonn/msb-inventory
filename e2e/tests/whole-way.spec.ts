import type { Page } from "@playwright/test"
import { ItemTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { uniqueName } from "../fixtures/names"

// The whole way to an item (UX-046). Seed data: Werkstatt (id 1, no photo)
// → Werkbank 1 (id 10, photo)

const db = openDatabase()

/** An item of its own on Werkbank 1, marked in its photo */
async function itemOnBench() {
  const name = uniqueName("Auf der Werkbank")
  const [item] = await db
    .insert(ItemTable)
    .values({
      name,
      locationId: 10,
      parentLocationMarker: { id: 10, x: 40, y: 60 },
    })
    .returning({ id: ItemTable.id })
  return { id: item.id, name }
}

const wholeWay = (page: Page) =>
  page.getByRole("dialog", { name: "Weg zum Item" })

test.describe("The whole way to an item", () => {
  test("shows every step from the outside in, with the marker", async ({
    page,
  }) => {
    const item = await itemOnBench()
    await page.goto(`/i/${item.id}`)
    await page.getByRole("button", { name: "Ganzen Weg zeigen" }).click()

    const way = wholeWay(page)
    await expect(way.getByRole("listitem")).toHaveCount(2)
    await expect(way.getByRole("link")).toHaveText([
      "1Werkstatt",
      "2Werkbank 1",
    ])
    await expect(
      way.getByRole("img", { name: "Foto von Werkbank 1" }),
    ).toBeVisible()
    await expect(way.getByText(`Markiert: ${item.name}`)).toBeVisible()
  })

  test("a small location picture opens the way at that step", async ({
    page,
  }) => {
    const item = await itemOnBench()
    await page.goto(`/i/${item.id}`)
    const picture = page.getByRole("button", {
      name: "Werkstatt auf dem Weg zeigen",
    })
    await picture.click()
    await expect(
      wholeWay(page).getByRole("link", { name: /Werkstatt/ }),
    ).toBeFocused()

    await wholeWay(page).getByRole("button", { name: "Schließen" }).click()
    await expect(wholeWay(page)).toBeHidden()
    await expect(picture).toBeFocused()
  })

  test("opens at the tapped step on a phone", async ({ page }) => {
    // Seed item 1 lies in Werkstatt → Werkbank 1 → Schublade 1
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto("/i/1")
    await page
      .getByRole("button", { name: "Werkbank 1 auf dem Weg zeigen" })
      .click()
    const step = wholeWay(page).getByRole("link", { name: /Werkbank 1/ })
    await expect(step).toBeFocused()
    await expect(step).toBeInViewport({ ratio: 1 })
  })

  test("a step opens its location; going back returns to the item", async ({
    page,
  }) => {
    const item = await itemOnBench()
    await page.goto(`/i/${item.id}`)
    await page.getByRole("button", { name: "Ganzen Weg zeigen" }).click()
    await wholeWay(page)
      .getByRole("link", { name: /Werkbank 1/ })
      .click()
    await expect(page).toHaveURL("/locations?id=10")

    await page.goBack()
    await expect(page).toHaveURL(`/i/${item.id}`)
    await expect(
      page.getByRole("heading", { level: 1, name: item.name }),
    ).toBeVisible()
    await expect(wholeWay(page)).toHaveCount(0)
  })
})
