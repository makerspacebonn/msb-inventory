import type { Page } from "@playwright/test"
import { eq, sql } from "drizzle-orm"
import { ItemTable, LocationTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { chooseMore } from "../fixtures/itemPage"
import { addItem } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"

// A change and its changelog entry are saved together or not at all
// (ARCH-012). A trigger makes the changelog refuse entries naming
// FAILS_IN_CHANGELOG, as if writing it broke down; the change itself must
// then not be saved either

const db = openDatabase()
const FAILS = "FAILS_IN_CHANGELOG"

// Every worker runs this; the lock keeps them from replacing the trigger at
// the same moment. It stays in the throwaway e2e database and only touches
// entries with the marker
test.beforeAll(async () => {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(4012)`)
    await tx.execute(
      sql.raw(`
      CREATE OR REPLACE FUNCTION fail_marked_changelog() RETURNS trigger AS $$
      BEGIN
        IF coalesce(NEW.after_values::text, NEW.before_values::text) LIKE '%${FAILS}%' THEN
          RAISE EXCEPTION 'changelog refused for the test';
        END IF;
        RETURN NEW;
      END $$ LANGUAGE plpgsql;
      CREATE OR REPLACE TRIGGER fail_marked_changelog BEFORE INSERT ON changelog
        FOR EACH ROW EXECUTE FUNCTION fail_marked_changelog();
    `),
    )
  })
})

/** Waits until a server step answered, whatever it answered */
const answered = (page: Page) =>
  page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().includes("/_serverFn/"),
  )

const itemNamed = async (id: number) =>
  (
    await db
      .select({ name: ItemTable.name })
      .from(ItemTable)
      .where(eq(ItemTable.id, id))
  )[0]?.name

const locationNamed = async (id: number) =>
  (
    await db
      .select({ name: LocationTable.name })
      .from(LocationTable)
      .where(eq(LocationTable.id, id))
  )[0]?.name

async function addLocation(name: string): Promise<number> {
  const [location] = await db
    .insert(LocationTable)
    .values({ name })
    .returning({ id: LocationTable.id })
  return location.id
}

test.describe("A change and its changelog entry", () => {
  test("an item isn't renamed when its changelog entry fails", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Atomar")
    const itemId = await addItem(name)
    await page.goto(`/items/add?itemId=${itemId}`)
    await page.getByLabel("Name", { exact: true }).fill(`${name} ${FAILS}`)
    const done = answered(page)
    await page.getByRole("button", { name: "Speichern" }).click()
    await done
    expect(await itemNamed(itemId)).toBe(name)
  })

  test("an item isn't deleted when its changelog entry fails", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName(`Bleibt ${FAILS}`)
    const itemId = await addItem(name)
    await page.goto(`/i/${itemId}`)
    await chooseMore(page, "Item löschen")
    const done = answered(page)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Löschen" })
      .click()
    await done
    expect(await itemNamed(itemId)).toBe(name)
  })

  test("a location isn't renamed when its changelog entry fails", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Atomar-Ort")
    const locationId = await addLocation(name)
    await page.goto(`/locations/${locationId}/edit`)
    await page.getByLabel("Name").fill(`${name} ${FAILS}`)
    const done = answered(page)
    await page.getByRole("button", { name: "Speichern" }).click()
    await done
    expect(await locationNamed(locationId)).toBe(name)
  })

  test("a location isn't deleted when its changelog entry fails", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName(`Ort bleibt ${FAILS}`)
    const locationId = await addLocation(name)
    await page.goto(`/locations?id=${locationId}`)
    await page.getByRole("button", { name: "Location löschen" }).click()
    const done = answered(page)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Löschen" })
      .click()
    await done
    expect(await locationNamed(locationId)).toBe(name)
  })

  test("no location is created when its changelog entry fails", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName(`Neu ${FAILS}`)
    await page.goto("/locations")
    await page.getByRole("button", { name: "Neue Location" }).click()
    await page.getByLabel("Name").fill(name)
    const done = answered(page)
    await page.getByRole("button", { name: "Erstellen" }).click()
    await done
    expect(await db.$count(LocationTable, eq(LocationTable.name, name))).toBe(0)
  })
})
