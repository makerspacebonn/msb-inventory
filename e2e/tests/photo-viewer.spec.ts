import type { Locator, Page } from "@playwright/test"
import { ItemTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { uniqueName } from "../fixtures/names"
import { tooSmall } from "../fixtures/sizes"

// Location photos full screen with zoom (UX-045). Seed data: "Werkbank 1"
// (id 10) has a 4:3 photo

const db = openDatabase()
test.afterAll(() => db.$client.end())

const PHONE = { width: 375, height: 812 }

/** An item of its own on Werkbank 1, its marker a bit right of the middle */
async function itemOnBench(): Promise<number> {
  const [item] = await db
    .insert(ItemTable)
    .values({
      name: uniqueName("Im Regal"),
      locationId: 10,
      parentLocationMarker: { id: 10, x: 60, y: 55 },
    })
    .returning({ id: ItemTable.id })
  return item.id
}

async function openLocationPhoto(page: Page) {
  await page
    .getByRole("button", { name: "Foto von Werkbank 1 im Vollbild" })
    .click()
  const viewer = page.getByRole("dialog", { name: "Werkbank 1" })
  await expect(viewer).toBeVisible()
  return viewer
}

const zoom = (viewer: Locator) => viewer.getByRole("status", { name: "Zoom" })

/** The marker's middle and size, and the middle of the screen */
async function markerBox(viewer: Locator) {
  const box = await viewer.getByTestId("marker").boundingBox()
  if (!box) throw new Error("no marker")
  return { x: box.x + box.width / 2, size: box.width }
}

/** Two fingers on the photo, spreading apart */
async function pinchOut(photo: Locator) {
  await photo.evaluate((img) => {
    const box = img.getBoundingClientRect()
    const y = box.top + box.height / 2
    const middle = box.left + box.width / 2
    const fire = (type: string, pointerId: number, x: number) =>
      img.dispatchEvent(
        new PointerEvent(type, {
          pointerId,
          clientX: x,
          clientY: y,
          bubbles: true,
          pointerType: "touch",
        }),
      )
    fire("pointerdown", 1, middle - 40)
    fire("pointerdown", 2, middle + 40)
    fire("pointermove", 2, middle + 80)
    fire("pointermove", 2, middle + 120)
    fire("pointerup", 2, middle + 120)
    fire("pointerup", 1, middle - 40)
  })
}

test.describe("Location photo full screen", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(PHONE)
  })

  test("opens with its marker and zooms towards it", async ({ page }) => {
    const id = await itemOnBench()
    await page.goto(`/i/${id}`)
    const viewer = await openLocationPhoto(page)
    await expect(viewer.getByTestId("marker")).toBeVisible()
    await expect(zoom(viewer)).toHaveText("100 %")
    const before = await markerBox(viewer)

    await viewer.getByRole("button", { name: "Vergrößern" }).click()
    await expect(zoom(viewer)).toHaveText("160 %")
    const after = await markerBox(viewer)
    // The marker moved to the middle and kept its size
    expect(Math.abs(after.x - PHONE.width / 2)).toBeLessThan(2)
    expect(after.size).toBe(before.size)

    await viewer.getByRole("button", { name: "Verkleinern" }).click()
    await expect(zoom(viewer)).toHaveText("100 %")
  })

  test("fits a phone screen", async ({ page }) => {
    const id = await itemOnBench()
    await page.goto(`/i/${id}`)
    await openLocationPhoto(page)
    expect(await tooSmall(page)).toEqual([])
  })

  test("zooms by double tap and with two fingers", async ({ page }) => {
    const id = await itemOnBench()
    await page.goto(`/i/${id}`)
    const viewer = await openLocationPhoto(page)
    const photo = viewer.getByRole("img", { name: "Foto von Werkbank 1" })

    await photo.dblclick()
    await expect(zoom(viewer)).toHaveText("250 %")
    await photo.dblclick()
    await expect(zoom(viewer)).toHaveText("100 %")

    await pinchOut(photo)
    await expect(zoom(viewer)).not.toHaveText("100 %")
  })

  test("closing returns to the same place on the page", async ({ page }) => {
    const id = await itemOnBench()
    await page.goto(`/i/${id}`)
    const open = page.getByRole("button", {
      name: "Foto von Werkbank 1 im Vollbild",
    })
    await open.scrollIntoViewIfNeeded()
    const scrolled = await page.evaluate(() => window.scrollY)
    const viewer = await openLocationPhoto(page)
    await viewer.getByRole("button", { name: "Vergrößern" }).click()
    await viewer.getByRole("button", { name: "Schließen" }).click()

    await expect(viewer).toBeHidden()
    await expect(open).toBeFocused()
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
  })
})
