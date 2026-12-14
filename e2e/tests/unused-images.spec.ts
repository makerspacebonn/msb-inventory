import { randomUUID } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { eq } from "drizzle-orm"
import { ChangelogTable, ItemTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { theOne } from "../fixtures/defined"
import { uniqueName } from "../fixtures/names"

// OPS-004: admins remove images nothing needs anymore

const db = openDatabase()

function uploads(): string {
  const dir = process.env.E2E_UPLOADS
  if (!dir) throw new Error("E2E_UPLOADS is missing")
  return dir
}

const LONG_AGO = new Date("2026-01-01T00:00:00Z")

/** uid and gid of the user the app runs as */
const APP_USER = 1000

/** An image file in the app's items folder, written `when` */
function anImage(when = LONG_AGO): string {
  const name = `${randomUUID()}.jpg`
  const file = path.join(uploads(), "items", name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, "not decoded here")
  fs.utimesSync(file, when, when)
  // The tests run as root, the app as "bun" (SEC-008): as if it had stored them
  for (const written of [path.dirname(file), file]) {
    fs.chownSync(written, APP_USER, APP_USER)
  }
  return name
}

const stored = (name: string) =>
  fs.existsSync(path.join(uploads(), "items", name))

test("an admin removes only images nothing needs", async ({
  adminPage: page,
}) => {
  const unused = anImage()
  const shown = anImage()
  const undoable = anImage()
  const justUploaded = anImage(new Date())
  const item = theOne(
    await db
      .insert(ItemTable)
      .values({ name: uniqueName("Mit Bild"), imagePath: shown })
      .returning({ id: ItemTable.id }),
    "the new item",
  )
  const entries = await db
    .insert(ChangelogTable)
    .values({
      entityType: "item",
      // No such item: only the entry still names the image
      entityId: 2_000_000_001,
      changeType: "delete",
      beforeValues: { name: "Gelöscht", imagePath: undoable },
      changedFields: [],
    })
    .returning({ id: ChangelogTable.id })
  const entry = theOne(entries, "the new changelog entry")
  try {
    await page.goto("/backup", { waitUntil: "networkidle" })
    const section = page.getByRole("region", { name: "Ungenutzte Bilder" })
    await section
      .getByRole("button", { name: "Ungenutzte Bilder suchen" })
      .click()
    await expect(section.getByRole("status")).toContainText(
      /\d+ Bild(er)? braucht nichts mehr: [\d,]+ [KM]B/,
    )
    // Nothing is gone before confirming
    expect(stored(unused)).toBe(true)

    await section.getByRole("button", { name: "Löschen" }).click()
    const dialog = page.getByRole("dialog", {
      name: "Ungenutzte Bilder löschen",
    })
    await dialog.getByRole("button", { name: "Löschen" }).click()
    await expect(
      page.getByText(/Bild(er)? gelöscht, [\d,]+ [KM]B frei/),
    ).toBeVisible()

    expect({
      unused: stored(unused),
      shown: stored(shown),
      undoable: stored(undoable),
      justUploaded: stored(justUploaded),
    }).toEqual({
      unused: false,
      shown: true,
      undoable: true,
      justUploaded: true,
    })
  } finally {
    await db.delete(ItemTable).where(eq(ItemTable.id, item.id))
    await db.delete(ChangelogTable).where(eq(ChangelogTable.id, entry.id))
    for (const name of [unused, shown, undoable, justUploaded]) {
      fs.rmSync(path.join(uploads(), "items", name), { force: true })
    }
  }
})
