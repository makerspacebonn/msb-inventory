import { eq } from "drizzle-orm"
import { ItemTable, LocationTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { chooseMore } from "../fixtures/itemPage"
import { addItem } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"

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
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Löschen" })
      .click()

    await expect(
      page.getByRole("region", { name: /Notifications/ }),
    ).toContainText("Item nicht gefunden")
    await expect(page).toHaveURL(new RegExp(`/i/${itemId}$`))
  })

  test("deleting a location someone else deleted says so", async ({
    authenticatedPage: page,
  }) => {
    const [location] = await db
      .insert(LocationTable)
      .values({ name: uniqueName("Ort schon weg") })
      .returning({ id: LocationTable.id })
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
})
