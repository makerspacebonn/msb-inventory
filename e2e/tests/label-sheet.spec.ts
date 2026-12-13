import fs from "node:fs"
import type { BrowserContext, Page } from "@playwright/test"
import { expect, loginAs, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import {
  aMember,
  type Member,
  seededItemPage,
  seededLocationPage,
} from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Seed: "Regal A" holds "Fach A1" and "Fach A2"; no other test changes
// them.

// The label sheet belongs to the user: each test logs in as a new member of
// its own, so parallel tests don't share a list
async function openAs(context: BrowserContext, member: Member) {
  await loginAs(context, member)
  const page = await context.newPage()
  await page.goto("/labels")
  // Visitors get the login prompt instead. The header's user name can't be
  // checked: on a phone it sits in the closed menu
  await expect(
    page.getByRole("heading", { name: "Etiketten drucken" }),
  ).toBeVisible()
  return page
}

const labelList = (page: Page) => page.getByRole("list", { name: "Etiketten" })

async function addFromSearch(page: Page, query: string, button: string) {
  await page
    .getByRole("searchbox", { name: "Items und Orte für Etiketten suchen" })
    .fill(query)
  await page
    .getByRole("list", { name: "Suchergebnisse" })
    .getByRole("button", { name: button, exact: true })
    .click()
}

test.describe("Label sheets", () => {
  test("creates a PDF for the selected labels, from the chosen start label", async ({
    context,
  }) => {
    const page = await openAs(context, await aMember())
    await expect(
      page.getByRole("heading", { name: "Etiketten drucken" }),
    ).toBeVisible()
    await expect(
      page.getByText("Noch keine Etiketten ausgewählt"),
    ).toBeVisible()

    await addFromSearch(page, "Regal A", "Regal A mit Unterorten hinzufügen")
    await addFromSearch(page, "Bohrmaschine", "Bohrmaschine Makita hinzufügen")

    const list = labelList(page)
    for (const name of [
      "Regal A",
      "Fach A1",
      "Fach A2",
      "Bohrmaschine Makita",
    ]) {
      await expect(list.getByText(name, { exact: true })).toBeVisible()
    }
    await list.getByRole("spinbutton", { name: "Anzahl für Fach A1" }).fill("2")
    await expect(
      page.getByRole("heading", { name: "3. Etiketten (5)" }),
    ).toBeVisible()

    // Start on the 5th label of a partly used sheet
    await page.getByRole("button", { name: "Etikett 5", exact: true }).click()
    await expect(
      page.getByRole("button", { name: "Etikett 5", exact: true }),
    ).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByText("Beginnt bei Etikett 5")).toBeVisible()

    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "PDF erstellen" }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(
      /^etiketten-\d{4}-\d{2}-\d{2}\.pdf$/,
    )
    const pdf = fs.readFileSync(await file.path())
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
    // 5 labels from label 5 of 18 fit on one sheet
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(1)

    // The next print continues after the 5 printed labels
    await expect(
      page.getByRole("button", { name: "Etikett 10", exact: true }),
    ).toHaveAttribute("aria-pressed", "true")
  })

  test("collects items and locations while browsing, only when started", async ({
    context,
  }) => {
    const page = await openAs(context, await aMember())
    const toggle = page.getByRole("button", { name: "Auf den Etikettenbogen" })

    // Not collecting: item pages stay as they are
    await page.goto(await seededItemPage("Bohrmaschine Makita"))
    await expect(
      page.getByRole("heading", { name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    await expect(toggle).toHaveCount(0)

    await page.goto("/labels")
    await page.getByRole("button", { name: "Beim Stöbern sammeln" }).click()
    await expect(
      page.getByRole("link", { name: "Etikettenbogen: 0 Etiketten" }),
    ).toBeVisible()

    await page.goto(await seededItemPage("Bohrmaschine Makita"))
    await toggle.click()
    await expect(
      page.getByRole("button", { name: "Auf dem Etikettenbogen" }),
    ).toHaveAttribute("aria-pressed", "true")

    await page.goto(await seededLocationPage("Regal A"))
    await page.getByRole("button", { name: "Mit Unterorten" }).click()
    await expect(
      page.getByRole("link", { name: "Etikettenbogen: 4 Etiketten" }),
    ).toBeVisible()

    await page
      .getByRole("link", { name: "Etikettenbogen: 4 Etiketten" })
      .click()
    const list = labelList(page)
    for (const name of [
      "Bohrmaschine Makita",
      "Regal A",
      "Fach A1",
      "Fach A2",
    ]) {
      await expect(list.getByText(name, { exact: true })).toBeVisible()
    }

    // Clearing the list also ends collecting
    await page.getByRole("button", { name: "Liste leeren" }).click()
    await expect(
      page.getByText("Noch keine Etiketten ausgewählt"),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: /^Etikettenbogen:/ }),
    ).toHaveCount(0)
    await page.goto(await seededItemPage("Bohrmaschine Makita"))
    await expect(
      page.getByRole("heading", { name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    await expect(toggle).toHaveCount(0)
  })

  test("adds all items of a location, including its sublocations", async ({
    context,
  }) => {
    // "Filament PLA Schwarz" lies in Fach A1, "Schraubenset M3" in Fach A2,
    // both below Regal A; "Bohrmaschine Makita" lies elsewhere
    const page = await openAs(context, await aMember())
    await addFromSearch(page, "Regal A", "Alle Items in Regal A hinzufügen")

    const list = labelList(page)
    await expect(
      list.getByText("Filament PLA Schwarz", { exact: true }),
    ).toBeVisible()
    await expect(
      list.getByText("Schraubenset M3", { exact: true }),
    ).toBeVisible()
    await expect(
      list.getByText("Bohrmaschine Makita", { exact: true }),
    ).toHaveCount(0)
    // Only items: the locations themselves aren't added
    await expect(list.getByText("Regal A", { exact: true })).toHaveCount(0)
  })

  test("is the same on every device of the user, and only theirs", async ({
    browser,
    authenticatedPage: someoneElse,
  }) => {
    const phoneContext = await browser.newContext({
      viewport: PHONE,
    })
    const computerContext = await browser.newContext()
    const member = await aMember()
    try {
      // Collect on the phone while walking through the space
      const phone = await openAs(phoneContext, member)
      await phone.getByRole("button", { name: "Beim Stöbern sammeln" }).click()
      await phone.goto(await seededItemPage("Bohrmaschine Makita"))
      await phone
        .getByRole("button", { name: "Auf den Etikettenbogen" })
        .click()
      await expect(
        phone.getByRole("button", { name: "Auf dem Etikettenbogen" }),
      ).toBeVisible()
      // The header is fullest while collecting (UX-036)
      expect(await tooSmall(phone)).toEqual([])
      await phone.goto("/labels")
      await addFromSearch(phone, "Regal A", "Regal A hinzufügen")
      expect(await tooSmall(phone)).toEqual([])
      await phone
        .getByRole("button", { name: "Etikett 3", exact: true })
        .click()
      await expect(
        phone.getByRole("button", { name: "Etikett 3", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")

      // Print on the computer: same labels, same next free label
      const computer = await openAs(computerContext, member)
      const list = labelList(computer)
      await expect(
        list.getByText("Bohrmaschine Makita", { exact: true }),
      ).toBeVisible()
      await expect(list.getByText("Regal A", { exact: true })).toBeVisible()
      await expect(
        computer.getByRole("button", { name: "Etikett 3", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")

      // Another user doesn't see them
      await someoneElse.goto("/labels")
      await expect(
        someoneElse.getByText("Noch keine Etiketten ausgewählt"),
      ).toBeVisible()
      await expect(
        someoneElse.getByRole("button", { name: "Etikett 1", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")

      // Printing moves the next free label on for both
      const download = computer.waitForEvent("download")
      await computer.getByRole("button", { name: "PDF erstellen" }).click()
      await download
      await expect(
        computer.getByRole("button", { name: "Etikett 5", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")

      // Clearing on the computer clears the phone's list too
      await computer.getByRole("button", { name: "Liste leeren" }).click()
      await expect(
        computer.getByText("Noch keine Etiketten ausgewählt"),
      ).toBeVisible()
      await phone.reload()
      await expect(
        phone.getByText("Noch keine Etiketten ausgewählt"),
      ).toBeVisible()
      await expect(
        phone.getByRole("button", { name: "Etikett 5", exact: true }),
      ).toHaveAttribute("aria-pressed", "true")
    } finally {
      await phoneContext.close()
      await computerContext.close()
    }
  })

  test("isn't available to visitors", async ({ page }) => {
    await page.goto("/labels")
    await expect(
      page.getByRole("heading", { name: "Dafür musst du angemeldet sein." }),
    ).toBeVisible()
    await expect(
      page.getByRole("main").getByRole("link", { name: "Anmelden" }),
    ).toBeVisible()
  })
})
