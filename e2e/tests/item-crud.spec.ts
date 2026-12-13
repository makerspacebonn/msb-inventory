import path from "node:path"
import { fileURLToPath } from "node:url"
import { createItemInApp } from "../fixtures/app"
import { endLogin, expect, test } from "../fixtures/auth.fixture"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { addItem, seededItem, seededItemPage } from "../fixtures/records"

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

test.describe("Item CRUD Operations", () => {
  test.describe("Create Item", () => {
    test("opens the add item page from the navigation", async ({
      authenticatedPage: page,
    }) => {
      await page.goto("/items")

      await page
        .getByRole("banner")
        .getByRole("link", { name: "Item hinzufügen" })
        .click()

      await expect(page).toHaveURL("/items/add")
      await expect(page.getByLabel("Name", { exact: true })).toBeVisible()
    })

    test("requires an item name", async ({ authenticatedPage: page }) => {
      await page.goto("/items/add")

      await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

      await expect(
        page.getByText("Muss mindestens einen Buchstaben haben!"),
      ).toBeVisible()
      await expect(page).toHaveURL("/items/add")
    })

    test("refuses a name of only spaces", async ({
      authenticatedPage: page,
    }) => {
      await page.goto("/items/add")
      await page.getByLabel("Name", { exact: true }).fill("   ")
      await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

      await expect(
        page.getByText("Muss mindestens einen Buchstaben haben!"),
      ).toBeVisible()
      await expect(page).toHaveURL("/items/add")
    })

    test("creates a new item", async ({ authenticatedPage: page }) => {
      const name = uniqueName("E2E Test Item")
      await createItemInApp(page, name)
      await expect(
        page.getByRole("heading", { level: 1, name, exact: true }),
      ).toBeVisible()
    })

    test("creates an item with a cropped photo", async ({
      authenticatedPage: page,
    }) => {
      const name = uniqueName("E2E Photo Item")
      await page.goto("/items/add")
      await page.getByLabel("Name", { exact: true }).fill(name)

      await page.getByLabel("Bild auswählen").setInputFiles(photo)
      const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
      await expect(cropper).toBeVisible()
      // Enabled once the cropper has measured the image
      const use = cropper.getByRole("button", { name: "Nutzen" })
      await expect(use).toBeEnabled()
      await use.click()
      await expect(cropper).toBeHidden()
      await expect(
        page.getByRole("img", { name: "Bild 1 von 1" }),
      ).toBeVisible()

      await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

      await expect(page).toHaveURL(/\/i\/\d+$/)
      const image = page.getByRole("img", { name, exact: true })
      await expect(image).toHaveAttribute(
        "src",
        /^\/img\/items\/.+\.jpg(\?size=[sm])?$/,
      )
      // The stored file is served and decodes as an image
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0)
    })
  })

  test.describe("Edit Item", () => {
    test("opens the edit form from the item page", async ({
      authenticatedPage: page,
    }) => {
      await page.goto(await seededItemPage("Bohrmaschine Makita"))

      await page.getByRole("link", { name: "Bearbeiten" }).click()

      await expect(page).toHaveURL(
        `/items/add?itemId=${await seededItem("Bohrmaschine Makita")}`,
      )
      await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
        "Bohrmaschine Makita",
      )
    })

    test("saves an edited item", async ({ authenticatedPage: page }) => {
      // Uses its own item, so other tests reading seed items aren't affected
      const originalName = uniqueName("Edit Test")
      const id = await addItem(originalName)

      await page.goto(`/items/add?itemId=${id}`)
      const nameInput = page.getByLabel("Name", { exact: true })
      await expect(nameInput).toHaveValue(originalName)
      await nameInput.fill(`${originalName} (edited)`)
      await page.getByRole("button", { name: "Speichern" }).click()

      await expect(page).toHaveURL(`/i/${id}`)
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: `${originalName} (edited)`,
        }),
      ).toBeVisible()
    })
  })

  test.describe("Delete Item", () => {
    test("asks for confirmation and keeps the item on cancel", async ({
      authenticatedPage: page,
    }) => {
      const name = uniqueName("Delete Test")
      const id = await addItem(name)
      await page.goto(`/i/${id}`)

      await chooseMore(page, "Item löschen")
      const dialog = page.getByRole("dialog")
      await expect(dialog).toContainText(name)

      await dialog.getByRole("button", { name: "Abbrechen" }).click()

      await expect(dialog).toBeHidden()
      await page.reload()
      await expect(page).toHaveURL(`/i/${id}`)
      await expect(
        page.getByRole("heading", { level: 1, name, exact: true }),
      ).toBeVisible()
    })

    test("deletes the item after confirmation", async ({
      authenticatedPage: page,
    }) => {
      const id = await addItem(uniqueName("Delete Me"))
      await page.goto(`/i/${id}`)

      await chooseMore(page, "Item löschen")
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Löschen" })
        .click()

      await expect(page).toHaveURL("/items")
      await page.goto(`/i/${id}`)
      await expect(
        page.getByRole("heading", { name: "Item nicht gefunden" }),
      ).toBeVisible()
    })
  })

  test.describe("Errors", () => {
    test("asks to log in again when the session ran out while editing", async ({
      authenticatedPage: page,
    }) => {
      const name = uniqueName("Session Ended")
      await page.goto("/items/add")
      await page.getByLabel("Name", { exact: true }).fill(name)

      // The session ends, e.g. it expired or the user logged out elsewhere
      await endLogin(page)
      await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

      // The dialog only appears for the code UNAUTHORIZED, so it also shows
      // that the error's code made it to the browser. Logging in again and
      // keeping the input: login-ended.spec.ts
      await expect(
        page.getByRole("dialog", { name: "Du bist nicht mehr angemeldet" }),
      ).toBeVisible()
      await expect(page).toHaveURL("/items/add")
    })
  })
})
