import type { Page } from "@playwright/test"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { seededLocation } from "../fixtures/records"

// UX-041: on a slow connection the page is visible before its scripts have
// loaded. What is typed until then must stay

/** Opens a page without its scripts; they load when `start` is called */
async function openSlowly(page: Page, url: string) {
  let start = () => {}
  const started = new Promise<void>((resolve) => {
    start = resolve
  })
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await started
    await route.continue()
  })
  await page.goto(url, { waitUntil: "commit" })
  return async () => {
    // Only known in the browser, so it shows whether the page has started
    const logout = page.getByRole("button", { name: "Abmelden" })
    await expect(logout).toHaveCount(0)
    start()
    await expect(logout).toBeVisible()
  }
}

test("a new item keeps what was typed before the page started", async ({
  authenticatedPage: page,
}) => {
  const name = uniqueName("Früh getippt")
  const start = await openSlowly(page, "/items/add")
  const fields = {
    Name: name,
    Beschreibung: "Erste Zeile\nZweite Zeile",
    Hersteller: "Früh GmbH",
    Modell: "F 41",
    Kategorie: "Frühes",
    "Weitere Infos": "Im Zug notiert",
  }
  for (const [label, text] of Object.entries(fields)) {
    await page.getByLabel(label, { exact: true }).pressSequentially(text)
  }
  await page.getByLabel("Name", { exact: true }).focus()
  await start()

  // Typing on goes where the user was, and nothing covers the form
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused()
  await expect(page.getByRole("listbox")).toHaveCount(0)
  await page.getByLabel("Name", { exact: true }).press("End")
  await page.keyboard.type(" weiter")
  for (const [label, text] of Object.entries(fields)) {
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(
      label === "Name" ? `${name} weiter` : text,
    )
  }

  // Not only visible, but also saved
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  await expect(
    page.getByRole("heading", { level: 1, name: `${name} weiter` }),
  ).toBeVisible()
  // Further information is folded away under "Details" (UX-044)
  await page.getByText("Details", { exact: true }).click()
  await expect(page.getByText("Früh GmbH", { exact: true })).toBeVisible()
  await expect(page.getByText("Zweite Zeile")).toBeVisible()
  await expect(page.getByText("Im Zug notiert")).toBeVisible()
})

test("pressing Enter before the page started doesn't clear the form", async ({
  authenticatedPage: page,
}) => {
  const name = uniqueName("Zu früh abgeschickt")
  const start = await openSlowly(page, "/items/add")
  await page.getByLabel("Name", { exact: true }).pressSequentially(name)
  await page.keyboard.press("Enter")
  await start()
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
  await expect(page).toHaveURL("/items/add")
})

test("several fields of one link keep what was typed", async ({
  authenticatedPage: page,
}) => {
  await startNewItem(page, uniqueName("Frühe Links"))
  await page.getByRole("button", { name: "Link hinzufügen" }).click()
  const linkName = page.getByLabel("Bezeichnung (freiwillig)")
  const linkUrl = page.getByLabel("Adresse", { exact: true })
  await linkName.fill("Anleitung")
  await linkUrl.fill("https://example.com/alt")
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  const id = page.url().split("/").at(-1)

  const start = await openSlowly(page, `/items/add?itemId=${id}`)
  await linkName.fill("Handbuch")
  await linkUrl.fill("https://example.com/neu")
  await start()
  await expect(linkName).toHaveValue("Handbuch")
  await expect(linkUrl).toHaveValue("https://example.com/neu")
})

test("editing a location keeps what was typed before the page started", async ({
  authenticatedPage: page,
}) => {
  // Not saved, so the seeded location stays as it is
  const start = await openSlowly(
    page,
    `/locations/${await seededLocation("Werkstatt")}/edit`,
  )
  const name = page.getByLabel("Name", { exact: true })
  await name.fill("Früh umbenannt")
  await page.getByLabel("Beschreibung").fill("Früh beschrieben")
  await start()
  await name.press("End")
  await page.keyboard.type("!")
  await expect(name).toHaveValue("Früh umbenannt!")
  await expect(page.getByLabel("Beschreibung")).toHaveValue("Früh beschrieben")
})

test("the search finds what was typed before the page started", async ({
  authenticatedPage: page,
}) => {
  const start = await openSlowly(page, "/")
  const search = page.getByRole("combobox", { name: "Items suchen" })
  await search.pressSequentially("Bohrmaschine")
  await start()
  await expect(search).toHaveValue("Bohrmaschine")
  await expect(
    page
      .getByRole("listbox", { name: "Suchergebnisse" })
      .getByRole("option")
      .first(),
  ).toContainText("Bohrmaschine")
})
