import type { Page } from "@playwright/test"
import { createItemInApp } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import { uniqueName } from "../fixtures/names"
import { seededItemPage } from "../fixtures/records"

// The item page answers "where is it?" first (UX-044). Seed data: item 2,
// "Lötstation Weller", lies in Werkstatt → Werkbank 1, which has a photo

const bar = (page: Page) =>
  page.getByRole("button", { name: "Mehr", exact: true }).locator("..")

test.describe("Item page", () => {
  test("shows name and location photo on the first phone screen", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE)
    await page.goto(await seededItemPage("Lötstation Weller"))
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
    await page.goto(await seededItemPage("Lötstation Weller"))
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
    await createItemInApp(page, uniqueName("Lötzinn"), { consumable: true })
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
    await createItemInApp(page, name)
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
    await page.goto(await seededItemPage("Lötstation Weller"))
    await page.getByRole("button", { name: "Mehr", exact: true }).click()
    await expect(
      page.getByRole("dialog", { name: "Mehr" }).getByRole("button"),
    ).toHaveText([
      "Ausleihen",
      "Zum Ausleihen sammeln",
      "Für Etiketten sammeln",
      "Etikett drucken",
      "QR-Code",
      "Zu Gruppe hinzufügen",
      "Ort entfernen",
      "Item löschen",
      "Schließen",
    ])
  })
})
