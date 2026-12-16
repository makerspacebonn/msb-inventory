import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { addItem, addLocation, seededLocation } from "../fixtures/records"

// Putting things away at the place one is at (UX-079). The E2E browser has
// no camera, so items are found by searching

async function openPutAway(page: Page, placeId: number) {
  await page.goto(`/locations?id=${placeId}`)
  await page.getByRole("button", { name: "Einräumen" }).click()
  return page.getByRole("dialog", { name: /^Einräumen in/ })
}

async function choose(page: Page, name: string) {
  const dialog = page.getByRole("dialog", { name: /^Einräumen in/ })
  await dialog.getByRole("searchbox", { name: "Item suchen" }).fill(name)
  return dialog
    .getByRole("list", { name: "Gefundene Items" })
    .getByRole("button", { name: new RegExp(name) })
}

const itemsHere = (page: Page) => page.getByRole("list", { name: "Items hier" })

test.describe("Putting things away (UX-079)", () => {
  test("starts with the camera; searching moves the field up", async ({
    authenticatedPage: page,
  }) => {
    const dialog = await openPutAway(page, await addLocation(uniqueName("Ort")))
    const field = dialog.getByRole("searchbox", { name: "Item suchen" })
    // No keyboard over the camera before one wants to search
    await expect(field).not.toBeFocused()
    const camera = dialog.getByText(/Kamera/)
    await expect(camera).toBeVisible()

    await field.click()
    await expect(camera).toBeHidden()
  })

  test("puts a found item here, and can take it back", async ({
    authenticatedPage: page,
  }) => {
    const old = uniqueName("Alt")
    const oldPlace = await addLocation(old)
    const here = await addLocation(uniqueName("Ziel"))
    const name = uniqueName("Zange")
    await addItem({ name, locationId: oldPlace })

    const dialog = await openPutAway(page, here)
    const result = await choose(page, name)
    await expect(result).toContainText(`liegt in ${old}`)
    await result.click()

    const done = dialog.getByRole("region", { name: "Eingeräumt" })
    await expect(done).toContainText(name)
    await done.getByRole("button", { name: `Rückgängig: ${name}` }).click()
    await expect(done).toContainText("Rückgängig gemacht")

    // It went back where it was
    await dialog.getByRole("button", { name: "Fertig" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByText("Hier liegt noch nichts.")).toBeVisible()
    await page.goto(`/locations?id=${oldPlace}`)
    await expect(itemsHere(page)).toContainText(name)
  })

  test("several in a row show on the place once done", async ({
    authenticatedPage: page,
  }) => {
    const here = await addLocation(uniqueName("Kiste"))
    const first = uniqueName("Schraube")
    const second = uniqueName("Mutter")
    await addItem({ name: first })
    await addItem({ name: second })

    const dialog = await openPutAway(page, here)
    await (await choose(page, first)).click()
    await (await choose(page, second)).click()
    await dialog.getByRole("button", { name: "Fertig" }).click()

    await expect(itemsHere(page)).toContainText(first)
    await expect(itemsHere(page)).toContainText(second)
  })

  test("says when an item is here already", async ({
    authenticatedPage: page,
  }) => {
    const here = await addLocation(uniqueName("Fach"))
    const name = uniqueName("Feile")
    await addItem({ name, locationId: here })

    await openPutAway(page, here)
    const result = await choose(page, name)
    await expect(result).toContainText("liegt schon hier")
    await result.click()
    await expect(page.getByText(`„${name}“ liegt schon hier`)).toBeVisible()
  })

  test("creates a new item right in this place", async ({
    authenticatedPage: page,
  }) => {
    const place = uniqueName("Regal")
    const here = await addLocation(place)
    const name = uniqueName("Neu hier")

    await page.goto(`/locations?id=${here}`)
    await chooseMore(page, "Neues Item hier anlegen")
    await page.getByLabel("Name", { exact: true }).fill(name)
    // No photo to mark on: saved at once, and back to the place
    await page.getByRole("button", { name: `In „${place}“ ablegen` }).click()

    await expect(page).toHaveURL(new RegExp(`/locations\\?id=${here}$`))
    await expect(itemsHere(page)).toContainText(name)
  })

  test("a new item in a place with a photo is marked on it", async ({
    authenticatedPage: page,
  }) => {
    const here = await seededLocation("Werkbank 1", "Werkstatt")
    const name = uniqueName("Markiert hier")

    await page.goto(`/items/add?in=${here}`)
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByRole("button", { name: "In „Werkbank 1“ ablegen" }).click()
    await expect(
      page.getByRole("heading", { name: "Position markieren" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Werkbank 1" }).click()
    await page.getByRole("button", { name: "Speichern", exact: true }).click()

    await expect(page).toHaveURL(new RegExp(`/locations\\?id=${here}$`))
    await expect(itemsHere(page)).toContainText(name)
  })

  test("a new item can still go to another place", async ({
    authenticatedPage: page,
  }) => {
    const here = await addLocation(uniqueName("Hier"))
    const name = uniqueName("Woanders")

    await page.goto(`/items/add?in=${here}`)
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByRole("button", { name: "Anderen Ort wählen" }).click()
    await expect(
      page.getByRole("heading", { name: `Ort auswählen für ${name}` }),
    ).toBeVisible()
  })
})
