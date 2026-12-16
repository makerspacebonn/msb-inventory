import type { Page } from "@playwright/test"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { addItem, seededLocation } from "../fixtures/records"

// UX-040: while a tapped location is still opening, nothing can be placed in
// the location before. Seed data: Werkstatt → Werkbank 2 (no image)

/** Holds all answers of the server back until the returned function is called */
async function holdAnswers(page: Page) {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/_serverFn/**", async (route) => {
    await released
    await route.continue()
  })
  return release
}

const placeHere = (page: Page) =>
  page.getByRole("button", { name: "Hier ablegen" })
const opening = (page: Page) => page.getByText("Ort wird geöffnet")
// The place's name: the page heading, or a section's in the item's picker
const current = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true })

async function addRootLocation(page: Page, name: string) {
  await page.goto("/locations")
  await page.getByRole("button", { name: "Neuer Ort" }).click()
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByRole("button", { name: "Anlegen" }).click()
  await expect(current(page, name)).toBeVisible()
}

/** The tapped location is opening; afterwards the item can go there */
async function expectPlacedIn(page: Page, name: string, release: () => void) {
  await expect(current(page, "Werkstatt")).toBeVisible()
  await expect(placeHere(page)).toBeDisabled()
  await expect(opening(page)).toBeVisible()
  await expect(page.getByRole("button", { name: "Neuer Ort" })).toBeDisabled()

  release()
  // No wait for the new location: the click itself has to wait for it
  await placeHere(page).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  // The URL changes before the item's page replaces the picker
  await expect(
    page.getByRole("heading", { name: "Wo finde ich es?" }),
  ).toBeVisible()
  await expect(page.getByText(name, { exact: true })).toBeVisible()
}

test.describe("While a location is opening", () => {
  test("a new item can't land in the previous one", async ({
    authenticatedPage: page,
  }) => {
    await startNewItem(page, uniqueName("Neu geöffnet"))
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await expect(current(page, "Werkstatt")).toBeVisible()

    const release = await holdAnswers(page)
    await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()
    await expectPlacedIn(page, "Werkbank 2", release)
  })

  test("an existing item can't land in the previous one", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem(uniqueName("Weggeräumt"))
    await page.goto(
      `/items/${id}/location/add?at=${await seededLocation("Werkstatt")}`,
    )
    await expect(current(page, "Werkstatt")).toBeVisible()

    const release = await holdAnswers(page)
    await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()
    await expectPlacedIn(page, "Werkbank 2", release)
  })

  test("the same holds for a recently used location", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem(uniqueName("Zuletzt"))
    const workbench = await seededLocation("Werkbank 2")
    await page.addInitScript(
      (id) =>
        localStorage.setItem(
          "msb-inventory:recent-locations",
          JSON.stringify([{ id, name: "Werkbank 2", path: "Werkstatt" }]),
        ),
      workbench,
    )
    await page.goto(
      `/items/${id}/location/add?at=${await seededLocation("Werkstatt")}`,
    )
    const recent = page.getByRole("list", { name: "Zuletzt verwendet" })
    await expect(recent).toBeVisible()

    const release = await holdAnswers(page)
    await recent
      .getByRole("button", { name: "Werkbank 2", exact: true })
      .click()
    await expectPlacedIn(page, "Werkbank 2", release)
  })

  test("a moved location can't land in the previous one", async ({
    authenticatedPage: page,
  }) => {
    const target = uniqueName("Ziel")
    await addRootLocation(page, target)
    await addRootLocation(page, uniqueName("Verschoben"))
    await page.getByRole("link", { name: "Bearbeiten", exact: true }).click()
    await page.getByRole("button", { name: "Verschieben" }).click()
    const topLevel = page.getByRole("button", {
      name: "Auf oberster Ebene ablegen",
    })
    await expect(topLevel).toBeEnabled()

    const release = await holdAnswers(page)
    await page.getByRole("button", { name: target, exact: true }).click()
    await expect(topLevel).toBeDisabled()
    await expect(opening(page)).toBeVisible()

    release()
    await placeHere(page).click()
    await expect(page.getByTestId("location-parent-path")).toHaveText(target)
  })

  test("going back to the form isn't undone by a late answer", async ({
    authenticatedPage: page,
  }) => {
    const target = uniqueName("Ziel")
    await addRootLocation(page, target)
    await addRootLocation(page, uniqueName("Bleibt"))
    await page.getByRole("link", { name: "Bearbeiten", exact: true }).click()
    await page.getByRole("button", { name: "Verschieben" }).click()

    const tile = page.getByRole("button", { name: target, exact: true })
    await expect(tile).toBeVisible()
    const release = await holdAnswers(page)
    await tile.click()
    await page.getByRole("button", { name: "Zurück", exact: true }).click()
    const form = page.getByRole("heading", { name: "Ort bearbeiten" })

    // Going back is a step in the history (UX-080), which waits for the
    // held answers too
    const answer = page.waitForResponse("**/_serverFn/**")
    release()
    await (await answer).finished()
    await expect(form).toBeVisible()
    // Give the page the chance to react to the answer, wrongly
    await page.evaluate(
      () => new Promise((resolve) => setTimeout(resolve, 200)),
    )
    await expect(form).toBeVisible()
  })

  test("a failure is reported, and the shown location can be used again", async ({
    authenticatedPage: page,
  }) => {
    await startNewItem(page, uniqueName("Offline"))
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()
    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await expect(current(page, "Werkstatt")).toBeVisible()

    await page.route("**/_serverFn/**", (route) => route.abort())
    await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()

    await expect(
      page.getByText("Der Ort konnte nicht geöffnet werden"),
    ).toBeVisible()
    await expect(opening(page)).toHaveCount(0)
    await expect(placeHere(page)).toBeEnabled()

    // Tapping it again works once the connection is back
    await page.unroute("**/_serverFn/**")
    await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()
    await expect(current(page, "Werkbank 2")).toBeVisible()
  })
})
