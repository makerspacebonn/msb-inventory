import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Groups of items that belong together (UX-039). Each test uses its own
// items and groups; seed data: Werkstatt → Werkbank 2 (no image). An item
// without a location counts as being somewhere else

type Place = "Werkbank 2" | null

/** Adds an item, optionally in a workbench, and returns its page's path */
async function addItem(page: Page, name: string, place: Place) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
  if (!place) {
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  } else {
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    // The recently used locations above have the same name, with a title
    await page
      .getByRole("button", { name: place, exact: true })
      .and(page.locator(":not([title])"))
      .click()
    await expect(
      page.getByRole("heading", { level: 2, name: place, exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Hier ablegen" }).click()
  }
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

const groupDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Zu Gruppe hinzufügen" })

/** On an item's page: puts it into a new group */
async function createGroup(page: Page, name: string, kind: "Set" | "System") {
  await page.getByRole("button", { name: "Zu Gruppe hinzufügen" }).click()
  await groupDialog(page).getByLabel("Name der Gruppe").fill(name)
  await groupDialog(page)
    .getByRole("radio", { name: new RegExp(`^${kind}`) })
    .check()
  await groupDialog(page)
    .getByRole("button", { name: "Als neue Gruppe anlegen" })
    .click()
  await expect(groupDialog(page)).toBeHidden()
}

/** On an item's page: puts it into an existing group */
async function joinGroup(page: Page, name: string) {
  await page.getByRole("button", { name: "Zu Gruppe hinzufügen" }).click()
  await groupDialog(page).getByLabel("Name der Gruppe").fill(name)
  await groupDialog(page)
    .getByRole("list", { name: "Vorhandene Gruppen" })
    .getByRole("button", { name: new RegExp(name) })
    .click()
  await expect(groupDialog(page)).toBeHidden()
}

const groupCard = (page: Page, name: string) =>
  page.getByRole("article", { name, exact: true })

test.describe("Item groups", () => {
  test("items in a group show each other with their location", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const group = uniqueName("Lötstation")
    const station = uniqueName("Station")
    const power = uniqueName("Netzteil")
    const stationPath = await addItem(page, station, "Werkbank 2")
    await createGroup(page, group, "Set")
    await expect(groupCard(page, group)).toContainText(
      "Noch keine anderen Items",
    )

    const powerPath = await addItem(page, power, "Werkbank 2")
    await joinGroup(page, group)
    const card = groupCard(page, group)
    await expect(card).toContainText("Set")
    await expect(
      card.getByRole("link", { name: new RegExp(station) }),
    ).toContainText("Werkbank 2")

    // Visitors see the group without the buttons
    const visitor = await browser.newPage()
    await visitor.goto(new URL(stationPath, page.url()).href)
    const visitorCard = groupCard(visitor, group)
    await expect(
      visitorCard.getByRole("link", { name: new RegExp(power) }),
    ).toBeVisible()
    await expect(visitorCard.getByRole("button")).toHaveCount(0)
    await expect(
      visitor.getByRole("button", { name: "Zu Gruppe hinzufügen" }),
    ).toHaveCount(0)
    await visitor.close()

    // The group's page lists every item with its location
    await card.getByRole("link", { name: group, exact: true }).click()
    await expect(
      page.getByRole("heading", { level: 1, name: group }),
    ).toBeVisible()
    const list = page.getByRole("main").getByRole("listitem")
    await expect(list.filter({ hasText: station })).toContainText("Werkbank 2")
    await expect(list.filter({ hasText: power })).toContainText("Werkbank 2")

    // Search results name the group and lead to it
    await page.goto(`/items?q=${encodeURIComponent(power)}`)
    const result = page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: power, exact: true }) })
    await result
      .getByRole("list", { name: "Gruppen" })
      .getByRole("link", { name: group })
      .click()
    await expect(page).toHaveURL(/\/groups\/\d+$/)

    // Taking an item out on its page
    await page.goto(powerPath)
    await groupCard(page, group)
      .getByRole("button", { name: `Aus "${group}" entfernen` })
      .click()
    await expect(groupCard(page, group)).toHaveCount(0)
  })

  test("a set points out parts stored somewhere else", async ({
    authenticatedPage: page,
  }) => {
    const group = uniqueName("Kamera-Set")
    await addItem(page, uniqueName("Kamera"), "Werkbank 2")
    await createGroup(page, group, "Set")
    const lensPath = await addItem(page, uniqueName("Objektiv"), null)
    await joinGroup(page, group)
    // Two parts in two places: none is "the" place
    await expect(groupCard(page, group)).toContainText(
      "liegen an verschiedenen Orten",
    )

    await addItem(page, uniqueName("Ersatzzelle"), "Werkbank 2")
    await joinGroup(page, group)
    await page.goto(lensPath)
    await expect(groupCard(page, group)).toContainText(
      "Dieses Item liegt woanders als der Rest des Sets",
    )
  })

  test("a system doesn't mind parts in different places", async ({
    authenticatedPage: page,
  }) => {
    const group = uniqueName("Zellen-System")
    await addItem(page, uniqueName("Schrauber"), "Werkbank 2")
    await createGroup(page, group, "System")
    await addItem(page, uniqueName("Wechselzelle 18V"), null)
    await joinGroup(page, group)
    await expect(groupCard(page, group)).toContainText("System")
    await expect(groupCard(page, group)).not.toContainText("woanders")
    await expect(groupCard(page, group)).not.toContainText("verschiedenen")
  })

  test("a group can be renamed and deleted; its items stay", async ({
    authenticatedPage: page,
  }) => {
    const group = uniqueName("Umbenennen")
    const item = uniqueName("Teil")
    const itemPath = await addItem(page, item, null)
    await createGroup(page, group, "Set")
    await groupCard(page, group)
      .getByRole("link", { name: group, exact: true })
      .click()

    await page.getByRole("button", { name: "Bearbeiten" }).click()
    const edit = page.getByRole("dialog", { name: "Gruppe bearbeiten" })
    await edit.getByLabel("Name").fill(`${group} neu`)
    await edit.getByRole("radio", { name: /^System/ }).check()
    await edit.getByRole("button", { name: "Speichern" }).click()
    await expect(
      page.getByRole("heading", { level: 1, name: `${group} neu` }),
    ).toBeVisible()
    await expect(page.getByText("System", { exact: true })).toBeVisible()

    await page.getByRole("button", { name: "Gruppe löschen" }).click()
    await page
      .getByRole("dialog", { name: "Gruppe löschen" })
      .getByRole("button", { name: "Löschen" })
      .click()
    await expect(page).toHaveURL(/\/items$/)

    await page.goto(itemPath)
    await expect(
      page.getByRole("heading", { level: 1, name: item }),
    ).toBeVisible()
    await expect(groupCard(page, `${group} neu`)).toHaveCount(0)
  })

  test("deleting an item takes it out of its groups", async ({
    authenticatedPage: page,
  }) => {
    const group = uniqueName("Löschen")
    const kept = uniqueName("Bleibt")
    const gone = uniqueName("Geht")
    await addItem(page, kept, null)
    await createGroup(page, group, "System")
    await addItem(page, gone, null)
    await joinGroup(page, group)

    await page.getByRole("button", { name: "Item löschen" }).click()
    await page
      .getByRole("dialog", { name: "Item löschen" })
      .getByRole("button", { name: "Löschen" })
      .click()
    await expect(page).toHaveURL(/\/items$/)

    await page.goto(`/items?q=${encodeURIComponent(kept)}`)
    await page
      .getByRole("main")
      .getByRole("list", { name: "Gruppen" })
      .getByRole("link", { name: group })
      .click()
    const list = page.getByRole("main").getByRole("listitem")
    await expect(list.filter({ hasText: kept })).toHaveCount(1)
    await expect(list.filter({ hasText: gone })).toHaveCount(0)
  })

  test("the changelog records group changes, and undo brings a group back", async ({
    adminPage: page,
  }) => {
    const group = uniqueName("Protokoll")
    const item = uniqueName("Mitglied")
    const itemPath = await addItem(page, item, null)
    await createGroup(page, group, "Set")
    await groupCard(page, group)
      .getByRole("link", { name: group, exact: true })
      .click()
    await page.getByRole("button", { name: "Gruppe löschen" }).click()
    await page
      .getByRole("dialog", { name: "Gruppe löschen" })
      .getByRole("button", { name: "Löschen" })
      .click()
    await expect(page).toHaveURL(/\/items$/)

    await page.goto("/changelog")
    const entries = page.getByTestId("changelog-entry").filter({
      has: page.getByRole("button", { name: new RegExp(group) }),
    })
    await expect(entries).toHaveCount(2)
    const deletion = entries.filter({
      has: page.getByRole("button", { name: /Gelöscht\s*Gruppe/ }),
    })
    await deletion.getByRole("button", { expanded: false }).click()
    await deletion.getByRole("button", { name: "Rückgängig" }).click()
    await page
      .getByRole("dialog", { name: "Änderung rückgängig machen?" })
      .getByRole("button", { name: "Ja, rückgängig machen" })
      .click()
    await expect(page.getByText("Änderung rückgängig gemacht")).toBeVisible()

    await page.goto(itemPath)
    await expect(groupCard(page, group)).toBeVisible()
  })
})
