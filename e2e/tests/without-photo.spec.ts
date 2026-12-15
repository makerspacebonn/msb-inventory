import path from "node:path"
import { fileURLToPath } from "node:url"
import { itemLink, openMoreFilters } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Items without a photo (UX-010). Each test adds its own, under a unique
// word, so the list holds only its items

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

test.describe("Items without a photo", () => {
  test("narrow a search, and adding a photo returns to the list", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Fotolos")
    const word = defined(name.split(" ")[1], "the name's unique word")
    await addItem(name)
    await addItem({ name: `${name} mit Bild`, imagePath: "seed.jpg" })

    await page.goto(`/items?q=${word}`)
    await expect(page.getByText(`2 Ergebnisse für „${word}“`)).toBeVisible()
    await (await openMoreFilters(page))
      .getByRole("link", { name: "Nur Items ohne Bild anzeigen" })
      .click()

    await expect(page.getByText(`1 Ergebnis für „${word}“`)).toBeVisible()
    await expect(itemLink(page, name)).toBeVisible()

    await page
      .getByRole("link", { name: `Foto hinzufügen für ${name}` })
      .click()
    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    const use = cropper.getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    await use.click()
    await expect(cropper).toBeHidden()
    await page.getByRole("button", { name: "Speichern" }).click()

    // Back at the same list, which the item has now left
    await expect(page.getByText(`0 Ergebnisse für „${word}“`)).toBeVisible()
    await expect(
      page.getByRole("list", { name: "Aktive Filter" }).getByText("Ohne Bild"),
    ).toBeVisible()
  })

  test("doesn't offer adding a photo to visitors", async ({ page }) => {
    await page.goto("/items?q=ohne:bild")
    await expect(
      page.getByRole("list", { name: "Aktive Filter" }).getByText("Ohne Bild"),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: /^Foto hinzufügen/ }),
    ).toHaveCount(0)
  })
})
