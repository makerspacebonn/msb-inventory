import { expect, test } from "../fixtures/auth.fixture"

// Item details from a product barcode (UX-050). The fake product database
// knows only 7630049200050; the fake AI then describes an "Akkuschrauber"
// by Bosch. The camera isn't tested here: the number is typed in
const KNOWN = "7630049200050"
const UNKNOWN = "4006381333931"

async function lookUp(page: import("@playwright/test").Page, ean: string) {
  await page.getByRole("button", { name: "Barcode scannen" }).click()
  const dialog = page.getByRole("dialog", { name: "Barcode scannen" })
  await dialog.getByLabel("Barcode-Nummer").fill(ean)
  await dialog.getByRole("button", { name: "Suchen" }).click()
  return dialog
}

test.describe("Barcode", () => {
  test("suggests a known product's details without overwriting what was typed", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    await page.getByLabel("Name", { exact: true }).fill("Mein Schrauber")

    const dialog = await lookUp(page, KNOWN)
    await expect(dialog).toHaveCount(0)
    await page
      .getByRole("dialog", { name: "Ist es eins von diesen?" })
      .getByRole("button", { name: "Keins davon" })
      .click()

    // What was typed stays; the product's name is offered beside it
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "Mein Schrauber",
    )
    const name = page.getByRole("group", {
      name: "KI-Vorschlag: Akkuschrauber",
    })
    await expect(name).toBeVisible()
    // The barcode itself is offered as a property, first
    const properties = page.getByRole("group", {
      name: "KI-Vorschlag für Eigenschaften",
    })
    // "(neu)" until an item has the property EAN
    await expect(properties.getByRole("listitem").first()).toHaveText(
      new RegExp(`^EAN: ${KNOWN}( \\(neu\\))?$`),
    )
    await properties.getByRole("button", { name: "Übernehmen" }).click()
    await expect(page.getByLabel("Name der Eigenschaft 1")).toHaveValue("EAN")
    await expect(page.getByLabel("Wert der Eigenschaft 1")).toHaveValue(KNOWN)

    await name.getByRole("button", { name: "Übernehmen" }).click()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "Akkuschrauber",
    )
  })

  test("says when a barcode is unknown and leaves the form as it was", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    await page.getByLabel("Name", { exact: true }).fill("Etwas")

    const dialog = await lookUp(page, UNKNOWN)
    await expect(
      dialog.getByText(`Zum Barcode ${UNKNOWN} ist kein Produkt bekannt.`, {
        exact: false,
      }),
    ).toBeVisible()
    await dialog.getByRole("button", { name: "Schließen" }).click()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Etwas")
    await expect(
      page.getByRole("group", { name: /^KI-Vorschlag/ }),
    ).toHaveCount(0)
  })

  test("refuses a mistyped number before looking it up", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    const dialog = await lookUp(page, "7630049200051")
    await expect(
      dialog.getByText("Das ist keine gültige Barcode-Nummer (EAN)."),
    ).toBeVisible()
  })
})
