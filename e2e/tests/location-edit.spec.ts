import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { chooseMore } from "../fixtures/itemPage"
import { seededLocationPage } from "../fixtures/records"

// Creates a top-level location and opens its page, so tests that change
// locations don't touch the seed data
async function createRootLocation(page: Page, name: string) {
  await page.goto("/locations")
  await page.getByRole("button", { name: "Neuer Ort" }).click()
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByRole("button", { name: "Anlegen" }).click()
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  return new URL(page.url()).searchParams.get("id")
}

async function openEditPage(page: Page) {
  await page.getByRole("link", { name: "Bearbeiten", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Ort bearbeiten" }),
  ).toBeVisible()
}

test.describe("Edit a location", () => {
  test("changes name and description", async ({ authenticatedPage: page }) => {
    const name = `E2E Edit ${Date.now()}`
    await createRootLocation(page, name)
    await openEditPage(page)

    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
    await page.getByLabel("Name", { exact: true }).fill(`${name} neu`)
    await page.getByLabel("Beschreibung").fill("Neue Beschreibung")
    await page.getByRole("button", { name: "Speichern" }).click()

    await expect(
      page.getByRole("heading", { name: `${name} neu`, exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Neue Beschreibung")).toBeVisible()
  })

  test("can't be saved without a name", async ({ authenticatedPage: page }) => {
    await createRootLocation(page, `E2E Leer ${Date.now()}`)
    await openEditPage(page)

    await page.getByLabel("Name", { exact: true }).fill("  ")

    await expect(page.getByRole("button", { name: "Speichern" })).toBeDisabled()
  })

  test("moves a location into another one", async ({
    authenticatedPage: page,
  }) => {
    const stamp = Date.now()
    const target = `E2E Ziel ${stamp}`
    const moved = `E2E Verschoben ${stamp}`
    await createRootLocation(page, target)
    await createRootLocation(page, moved)
    await openEditPage(page)

    await expect(page.getByTestId("location-parent-path")).toHaveText(
      "Oberste Ebene",
    )
    await page.getByRole("button", { name: "Verschieben" }).click()
    await expect(
      page.getByRole("heading", { name: "Neuen Ort wählen" }),
    ).toBeVisible()
    await page.getByRole("button", { name: target, exact: true }).click()
    await page.getByRole("button", { name: "Hier ablegen" }).click()

    await expect(page.getByTestId("location-parent-path")).toHaveText(target)
    await page.getByRole("button", { name: "Speichern" }).click()

    // The breadcrumb now leads through the new parent
    await expect(
      page.getByRole("heading", { name: moved, exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: target, exact: true }),
    ).toBeVisible()
  })

  test("refuses moving a location into its own sublocation", async ({
    authenticatedPage: page,
  }) => {
    const stamp = Date.now()
    const outer = `E2E Aussen ${stamp}`
    const inner = `E2E Innen ${stamp}`
    const outerId = await createRootLocation(page, outer)
    // Create the sublocation inside the outer location
    await chooseMore(page, "Neuer Unterort")
    await page.getByLabel("Name", { exact: true }).fill(inner)
    await page.getByRole("button", { name: "Anlegen" }).click()
    await expect(
      page.getByRole("heading", { name: inner, exact: true }),
    ).toBeVisible()

    await page.goto(`/locations?id=${outerId}`)
    await openEditPage(page)
    await page.getByRole("button", { name: "Verschieben" }).click()
    // The location itself isn't offered as its own parent
    await expect(
      page.getByRole("heading", { name: "Neuen Ort wählen" }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: outer, exact: true }),
    ).toHaveCount(0)

    // Its sublocations can't be reached via the search either
    await page.getByPlaceholder("Ort suchen …").fill(inner)
    await page.getByRole("button", { name: new RegExp(inner) }).click()

    await expect(
      page.getByText(
        "Ein Ort kann nicht in sich selbst oder einen seiner Unterorte verschoben werden",
      ),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Hier ablegen" }),
    ).toHaveCount(0)
  })

  test("back goes one step back and keeps what was entered (UX-080)", async ({
    authenticatedPage: page,
  }) => {
    const name = `E2E Schritt ${Date.now()}`
    await createRootLocation(page, name)
    await openEditPage(page)
    await page.getByLabel("Name", { exact: true }).fill(`${name} neu`)

    await page.getByRole("button", { name: "Verschieben" }).click()
    await expect(
      page.getByRole("heading", { name: "Neuen Ort wählen" }),
    ).toBeVisible()
    // The phone's back gesture
    await page.goBack()

    await expect(
      page.getByRole("heading", { name: "Ort bearbeiten" }),
    ).toBeVisible()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      `${name} neu`,
    )
  })

  test("leaving with unsaved changes asks first (UX-080)", async ({
    authenticatedPage: page,
  }) => {
    const name = `E2E Verwerfen ${Date.now()}`
    await createRootLocation(page, name)
    await openEditPage(page)
    await page.getByLabel("Name", { exact: true }).fill(`${name} neu`)

    const cancel = page.getByRole("button", { name: "Abbrechen" })
    const ask = page.getByRole("dialog", { name: "Änderungen verwerfen?" })
    await cancel.click()
    await ask.getByRole("button", { name: "Weiter bearbeiten" }).click()
    await expect(ask).toBeHidden()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      `${name} neu`,
    )

    await cancel.click()
    await ask.getByRole("button", { name: "Verwerfen" }).click()
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  })

  test("leaving without changes doesn't ask", async ({
    authenticatedPage: page,
  }) => {
    const name = `E2E Ohne ${Date.now()}`
    await createRootLocation(page, name)
    await openEditPage(page)
    await page.getByRole("button", { name: "Abbrechen" }).click()
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  })

  test("a new sublocation opens the same page in its parent (UX-080)", async ({
    authenticatedPage: page,
  }) => {
    const outer = `E2E Eltern ${Date.now()}`
    await createRootLocation(page, outer)
    await chooseMore(page, "Neuer Unterort")

    await expect(page.getByRole("heading", { name: "Neuer Ort" })).toBeVisible()
    await expect(page.getByTestId("location-parent-path")).toHaveText(outer)
    await expect(
      page.getByRole("button", { name: "Foto hinzufügen" }),
    ).toBeVisible()
  })

  test("isn't offered to visitors", async ({ page }) => {
    await page.goto(await seededLocationPage("Büro"))

    await expect(
      page.getByRole("heading", { name: "Büro", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Bearbeiten", exact: true }),
    ).toHaveCount(0)
  })
})

// ARCH-017: the same way as on an item's page
test.describe("The way to a location", () => {
  test("shows the way from the top level, with the marker", async ({
    page,
  }) => {
    // Schublade 1 sits in Werkstatt → Werkbank 1 (which has a photo)
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    await page.getByRole("button", { name: "Ganzen Weg zeigen" }).click()
    const way = page.getByRole("dialog", { name: "Weg zu diesem Ort" })
    await expect(way.getByRole("link")).toHaveText([
      "1Werkstatt",
      "2Werkbank 1",
    ])
    await expect(
      way.getByRole("img", { name: "Foto von Werkbank 1" }),
    ).toBeVisible()
    // The current location is what the way leads to, not a step of it
    await expect(way.getByRole("link", { name: /Schublade 1/ })).toHaveCount(0)

    await way.getByRole("button", { name: "Schließen" }).click()
    await expect(way).toBeHidden()
  })

  test("isn't offered for top-level locations", async ({ page }) => {
    await page.goto(await seededLocationPage("Werkstatt"))

    await expect(
      page.getByRole("heading", { name: "Werkstatt", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Ganzen Weg zeigen" }),
    ).toHaveCount(0)
  })
})
