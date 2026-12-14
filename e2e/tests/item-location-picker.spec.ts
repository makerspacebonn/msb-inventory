import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import { addLocation, seededItem, seededLocation } from "../fixtures/records"

// Seed data: "Test Item 30" lives in "Regal A" (Lager → Regal A),
// "Test Item 35" lives in "Fach A2" (Lager → Regal A → Fach A2)

/** Opens the location picker of a seeded item, at a seeded location */
async function openPicker(page: Page, item: string, at?: string) {
  const atParam = at ? `?at=${await seededLocation(at)}` : ""
  await page.goto(`/items/${await seededItem(item)}/location/add${atParam}`)
}

/** The picker's address shows this seeded location */
const showsAt = async (page: Page, location: string) =>
  expect(page).toHaveURL(
    new RegExp(`[?&]at=${await seededLocation(location)}(&|$)`),
  )

/** Seeded locations as "Zuletzt verwendet" keeps them */
const recentOf = async (locations: [string, string][]) =>
  Promise.all(
    locations.map(async ([name, path]) => ({
      id: await seededLocation(name),
      name,
      path,
    })),
  )
test.describe("Item Location Picker", () => {
  test("should start at the item's current location", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 30")

    await expect(
      page.getByRole("heading", { name: "Regal A", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Hier ablegen" }),
    ).toBeVisible()
  })

  test("should keep the position in the URL when opening a sublocation", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 30")

    await page.getByRole("button", { name: "Fach A1" }).click()

    await showsAt(page, "Fach A1")
    await expect(
      page.getByRole("heading", { name: "Fach A1", exact: true }),
    ).toBeVisible()
  })

  test("should show the real path after opening a search result", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 30")

    await page.getByPlaceholder("Location suchen...").fill("Werkbank 2")
    await page.getByRole("button", { name: /Werkbank 2/ }).click()

    await showsAt(page, "Werkbank 2")
    // Breadcrumb is Start → Werkstatt → Werkbank 2, not appended to Regal A
    await expect(page.getByRole("button", { name: "Werkstatt" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Regal A" })).toHaveCount(0)
  })

  test("finds locations by their description, name matches first", async ({
    authenticatedPage: page,
  }) => {
    const word = `Lötzubehör${Date.now()}`
    await addLocation(`Kiste ${word}`)
    await addLocation(`Schublade ${Date.now()}`, null, `Hier liegt ${word}`)
    await openPicker(page, "Test Item 30")

    await page.getByPlaceholder("Location suchen...").fill(word)

    const results = page.getByRole("button", { name: /Kiste|Schublade/ })
    await expect(results).toHaveCount(2)
    await expect(results.first()).toContainText(`Kiste ${word}`)
    await expect(results.last()).toContainText("Schublade")
  })

  test("says when the search failed, instead of searching forever", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 30")
    const search = page.getByPlaceholder("Location suchen...")
    await expect(search).toBeVisible()

    await page.route("**/_serverFn/**", (route) => route.abort())
    await search.fill("Werkbank")
    await expect(page.getByText("Die Suche hat nicht geklappt.")).toBeVisible()
    await expect(page.getByText("Suche...")).toHaveCount(0)

    // Typing again searches again
    await page.unrouteAll()
    await search.fill("Werkbank 2")
    await expect(page.getByRole("button", { name: /Werkbank 2/ })).toBeVisible()
  })

  test("should save the location directly when it has no image", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 35", "Werkbank 2")

    await page.getByRole("button", { name: "Hier ablegen" }).click()

    // The URL changes before the item page replaces the picker, so wait for
    // the item page before checking its location path
    await expect(page).toHaveURL(
      new RegExp(`/i/${await seededItem("Test Item 35")}$`),
    )
    await expect(
      // Exact: the picker's heading "Ort auswählen für Test Item 35" mustn't match
      page.getByRole("heading", {
        level: 1,
        name: "Test Item 35",
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByText("Werkbank 2", { exact: true })).toBeVisible()
  })

  test("offers creating a sublocation next to placing the item", async ({
    authenticatedPage: page,
  }) => {
    await openPicker(page, "Test Item 30", "Regal A")

    // A button next to "Hier ablegen", no longer a tile among the sublocations
    await expect(
      page.getByRole("button", { name: "Hier ablegen" }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Neue Location" }).click()
    await expect(page.getByLabel("Name")).toBeVisible()
  })

  test.describe("on a phone", () => {
    // Set after logging in: the login check looks for the user name, which
    // the header only shows on wider screens

    test("shows the first sublocations within the first screen", async ({
      authenticatedPage: page,
    }) => {
      const recent = await recentOf([
        ["Schublade 1", "Werkstatt → Werkbank 1"],
        ["Werkbank 2", "Werkstatt"],
        ["Fach A2", "Lager → Regal A"],
      ])
      await page.addInitScript((recent) => {
        localStorage.setItem(
          "msb-inventory:recent-locations",
          JSON.stringify(recent),
        )
      }, recent)
      await page.setViewportSize(PHONE)
      await openPicker(page, "Test Item 30", "Regal A")

      await expect(
        page.getByRole("button", { name: "Hier ablegen" }),
      ).toBeInViewport({ ratio: 1 })
      await expect(
        page.getByRole("button", { name: "Fach A1", exact: true }),
      ).toBeInViewport({ ratio: 1 })
    })

    test("removes a recent location by tapping its X", async ({
      authenticatedPage: page,
    }) => {
      const recentLocations = await recentOf([
        ["Schublade 1", "Werkstatt → Werkbank 1"],
        ["Werkbank 2", "Werkstatt"],
      ])
      await page.addInitScript((recent) => {
        // Only on the first load, so the removal survives the reload below
        if (sessionStorage.getItem("seeded")) return
        sessionStorage.setItem("seeded", "1")
        localStorage.setItem(
          "msb-inventory:recent-locations",
          JSON.stringify(recent),
        )
      }, recentLocations)
      await page.setViewportSize(PHONE)
      await openPicker(page, "Test Item 30", "Regal A")

      const recent = page.getByRole("list", { name: "Zuletzt verwendet" })
      await expect(recent.getByRole("listitem")).toHaveCount(2)
      await recent
        .getByRole("button", {
          name: 'Werkbank 2 aus "Zuletzt verwendet" entfernen',
        })
        .click()

      await expect(recent.getByRole("listitem")).toHaveCount(1)
      await expect(
        recent.getByRole("button", { name: "Schublade 1", exact: true }),
      ).toBeVisible()
      await page.reload()
      await expect(recent.getByRole("listitem")).toHaveCount(1)
    })
  })
})
