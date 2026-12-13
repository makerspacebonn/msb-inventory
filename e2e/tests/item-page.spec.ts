import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// The item page answers "where is it?" first (UX-044). Seed data: item 2,
// "Lötstation Weller", lies in Werkstatt → Werkbank 1, which has a photo

const PHONE = { width: 375, height: 812 }

const bar = (page: Page) =>
  page.getByRole("button", { name: "Mehr", exact: true }).locator("..")

/** Adds an item without a location and returns the path of its page */
async function addItem(page: Page, name: string, consumable = false) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page
    .getByRole("checkbox", { name: "Verbrauchsmaterial" })
    .setChecked(consumable)
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

test.describe("Item page", () => {
  test("shows name and location photo on the first phone screen", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE)
    await page.goto("/i/2")
    await expect(
      page.getByRole("heading", { level: 1, name: "Lötstation Weller" }),
    ).toBeInViewport({ ratio: 1 })
    // Its frame; the photo inside is cropped around the marker
    await expect(
      page.getByRole("img", { name: "Foto von Werkbank 1" }).locator(".."),
    ).toBeInViewport({ ratio: 1 })
    const way = page.getByRole("region", { name: "Wo finde ich es?" })
    await expect(way.getByRole("listitem")).toHaveText(["Werkstatt"])
    // The photo is cropped to fill the whole width
    const frame = page
      .getByRole("img", { name: "Foto von Werkbank 1" })
      .locator("..")
    const [frameBox, wayBox] = [
      await frame.boundingBox(),
      await way.boundingBox(),
    ]
    expect(
      Math.abs((frameBox?.width ?? 0) - (wayBox?.width ?? 0)),
    ).toBeLessThan(3)
  })

  test("keeps the actions at the bottom of the screen", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(PHONE)
    await page.goto("/i/2")
    const actions = bar(page)
    await expect(
      actions.getByRole("button", { name: "Nicht da" }),
    ).toBeVisible()
    await expect(
      actions.getByRole("link", { name: "Bearbeiten" }),
    ).toBeVisible()

    // Also on a short page: it fills the screen, the bar is at its end
    const box = await actions.boundingBox()
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(PHONE.height)
  })

  test("a consumable's main action is reordering", async ({
    authenticatedPage: page,
  }) => {
    await addItem(page, uniqueName("Lötzinn"), true)
    const actions = bar(page)
    await expect(
      actions.getByRole("button", { name: "Nachbestellen" }),
    ).toBeVisible()
    // Editing becomes an icon next to it
    await expect(
      actions.getByRole("link", { name: "Bearbeiten", exact: true }),
    ).toHaveText("")
    // Without a location it can't be missing from it
    await expect(actions.getByRole("button", { name: "Nicht da" })).toHaveCount(
      0,
    )
  })

  test("leaves no gaps for a missing photo, location or group", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Ohne alles")
    await addItem(page, name)
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
    await expect(
      page.getByRole("button", { name: /Fotos? ansehen/ }),
    ).toHaveCount(0)
    await expect(page.getByText("Kein Ort hinterlegt")).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "Gehört zusammen mit" }),
    ).toHaveCount(0)
    await expect(page.getByText("Details", { exact: true })).toHaveCount(0)
  })

  test("the rare actions are in the menu", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/i/2")
    await page.getByRole("button", { name: "Mehr", exact: true }).click()
    await expect(
      page.getByRole("dialog", { name: "Mehr" }).getByRole("button"),
    ).toHaveText([
      "Ausleihen",
      "Zum Ausleihen sammeln",
      "QR-Code und Etikett",
      "Zu Gruppe hinzufügen",
      "Ort entfernen",
      "Item löschen",
      "Schließen",
    ])
  })
})
