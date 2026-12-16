import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Everything works with the keyboard alone, and a screen reader hears
// enough (UX-042). Seed data: Werkstatt → Werkbank 1 has an image

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

declare global {
  interface Window {
    filePickerOpened: number
  }
}

/**
 * Whether a key opens the file picker. Counted at the file field: headless
 * Chromium doesn't reliably report the picker itself
 */
async function opensFilePicker(page: Page, key: string) {
  await page.evaluate(() => {
    const counting = window.filePickerOpened !== undefined
    window.filePickerOpened = 0
    if (counting) return
    document.addEventListener(
      "click",
      (e) => {
        if ((e.target as HTMLInputElement).type === "file") {
          e.preventDefault()
          window.filePickerOpened++
        }
      },
      { capture: true },
    )
  })
  await page.keyboard.press(key)
  await expect.poll(() => page.evaluate(() => window.filePickerOpened)).toBe(1)
}

test.describe("With the keyboard and a screen reader", () => {
  test("a marker on a location photo is placed and moved with keys", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await page.getByLabel("Name", { exact: true }).fill(uniqueName("Tastatur"))
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await page.getByRole("button", { name: "Werkbank 1", exact: true }).click()
    await page.getByRole("button", { name: "Hier ablegen" }).click()

    const surface = page.getByRole("button", { name: "Werkbank 1" })
    await expect(surface).toHaveAccessibleDescription(
      /Mit den Pfeiltasten verschieben.*Eingabetaste setzt/,
    )
    await surface.focus()
    await page.keyboard.press("Enter")
    const said = page.getByText(/^Markierung bei/)
    await expect(said).toHaveText(
      "Markierung bei 50 % von links, 50 % von oben",
    )
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Shift+ArrowUp")
    await expect(said).toHaveText(
      "Markierung bei 53 % von links, 40 % von oben",
    )

    await page.getByRole("button", { name: "Speichern", exact: true }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
  })

  test("after sending with errors, focus is on the field, its message tied to it", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    const name = page.getByLabel("Name", { exact: true })
    await expect(name).toBeFocused()
    await expect(name).toHaveAttribute("aria-invalid", "true")
    await expect(name).toHaveAccessibleDescription(
      "Muss mindestens einen Buchstaben haben!",
    )
    // Corrected, it's no longer marked
    await name.fill(uniqueName("Korrigiert"))
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await expect(name).not.toHaveAttribute("aria-invalid", "true")
  })

  test("the category picker says which option is highlighted", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    const category = page.getByRole("combobox", { name: "Kategorie" })
    await category.focus()
    // The categories come from the server
    await expect(page.getByRole("option").nth(1)).toBeVisible()
    await page.keyboard.press("ArrowDown")
    const highlighted = await category.getAttribute("aria-activedescendant")
    expect(highlighted).toBeTruthy()
    await expect(page.locator(`[id="${highlighted}"]`)).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await page.keyboard.press("ArrowDown")
    await expect(category).not.toHaveAttribute(
      "aria-activedescendant",
      highlighted ?? "",
    )
  })

  test("a picture is chosen, cropped and replaced with the keyboard", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/locations")
    await page.getByRole("button", { name: "Neuer Ort" }).click()
    // The photo is a step of the place's page (UX-080)
    await page.getByRole("button", { name: "Foto hinzufügen" }).click()
    const choose = page.getByRole("button", { name: /Bild wählen/ })
    await choose.focus()
    await opensFilePicker(page, "Enter")
    await page.getByLabel("Bild auswählen").setInputFiles(photo)

    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    await expect(cropper.getByRole("button", { name: "Nutzen" })).toBeEnabled()
    await expect(
      cropper.getByRole("group", { name: "Bildausschnitt" }),
    ).toBeVisible()
    await cropper.getByRole("slider", { name: "Vergrößerung" }).focus()
    await page.keyboard.press("ArrowRight")
    // Closed in German
    await expect(
      cropper.getByRole("button", { name: "Schließen" }),
    ).toBeVisible()
    await cropper.getByRole("button", { name: "Nutzen" }).focus()
    await page.keyboard.press("Enter")
    await expect(cropper).toBeHidden()

    // Focus lands on the new picture's button
    await expect(
      page.getByRole("button", { name: "Bild ändern" }),
    ).toBeFocused()
    await opensFilePicker(page, "Enter")
  })
})
