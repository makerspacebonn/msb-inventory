import { eq } from "drizzle-orm"
import { ItemTable, LocationTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { theOne } from "../fixtures/defined"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// ARCH-013: a change that fails says so in German, instead of doing nothing.
// Here someone else deleted the thing while the page was open

const db = openDatabase()

test.describe("A failed change", () => {
  test("deleting an item someone else deleted says so", async ({
    authenticatedPage: page,
  }) => {
    const itemId = await addItem(uniqueName("Schon weg"))
    await page.goto(`/i/${itemId}`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await db.delete(ItemTable).where(eq(ItemTable.id, itemId))

    await chooseMore(page, "Item löschen")
    const dialog = page.getByRole("dialog", { name: "Item löschen?" })
    await dialog.getByRole("button", { name: "Löschen" }).click()

    await expect(
      page.getByRole("region", { name: /Notifications/ }),
    ).toContainText("Item nicht gefunden")
    await expect(page).toHaveURL(new RegExp(`/i/${itemId}$`))
    // ARCH-017: the question stays, so it can be tried again or cancelled
    await expect(dialog.getByRole("button", { name: "Löschen" })).toBeEnabled()
    await dialog.getByRole("button", { name: "Abbrechen" }).click()
    await expect(dialog).toBeHidden()
  })

  test("deleting a location someone else deleted says so", async ({
    authenticatedPage: page,
  }) => {
    const location = theOne(
      await db
        .insert(LocationTable)
        .values({ name: uniqueName("Ort schon weg") })
        .returning({ id: LocationTable.id }),
      "the new location",
    )
    await page.goto(`/locations?id=${location.id}`)
    await page.getByRole("button", { name: "Location löschen" }).click()
    await db.delete(LocationTable).where(eq(LocationTable.id, location.id))

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Löschen" })
      .click()

    await expect(
      page.getByRole("region", { name: /Notifications/ }),
    ).toContainText("Location nicht gefunden")
  })

  // ARCH-017: every confirm dialog waits for its action and can't be sent
  // twice or closed meanwhile
  test("a confirm dialog is locked while its action runs", async ({
    authenticatedPage: page,
  }) => {
    const itemId = await addItem(uniqueName("Langsam weg"))
    await page.goto(`/i/${itemId}`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    let answer = () => {}
    const answered = new Promise<void>((resolve) => {
      answer = resolve
    })
    await page.route("**/_serverFn/**", async (route) => {
      if (route.request().method() === "POST") await answered
      await route.continue()
    })

    await chooseMore(page, "Item löschen")
    const dialog = page.getByRole("dialog", { name: "Item löschen?" })
    await dialog.getByRole("button", { name: "Löschen" }).click()

    await expect(dialog.getByRole("button", { name: "Löschen" })).toBeDisabled()
    await expect(
      dialog.getByRole("button", { name: "Abbrechen" }),
    ).toBeDisabled()
    await page.keyboard.press("Escape")
    await expect(dialog).toBeVisible()

    answer()
    await expect(page).toHaveURL(/\/items/)
    await expect(dialog).toBeHidden()
  })
})
