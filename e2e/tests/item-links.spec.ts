import type { Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import { ItemTable } from "../../src/drizzle/schema"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { addItem } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"

// An item's links say what they are and where they lead (UX-059)

const db = openDatabase()

const links = (page: Page) => page.getByRole("region", { name: "Links" })

/** Fills in link number `n` (from 1) of the item form */
async function fillLink(
  page: Page,
  n: number,
  link: { kind: string; address: string; name?: string },
) {
  const card = page.getByRole("listitem").filter({ hasText: `Link ${n}` })
  await card.getByLabel("Art").selectOption({ label: link.kind })
  await card.getByLabel("Adresse", { exact: true }).fill(link.address)
  if (link.name)
    await card.getByLabel("Bezeichnung (freiwillig)").fill(link.name)
}

test.describe("Item links", () => {
  test("links added in the form show their kind and where they lead", async ({
    authenticatedPage: page,
  }) => {
    await startNewItem(page, uniqueName("Mit Links"))
    await page.getByRole("button", { name: "Link hinzufügen" }).click()
    await fillLink(page, 1, {
      kind: "Anleitung",
      address: "https://example.com/handbuch.pdf",
      name: "Handbuch DE",
    })
    await page.getByRole("button", { name: "Link hinzufügen" }).click()
    // Typed without https://: completed on leaving the field
    await fillLink(page, 2, {
      kind: "Video",
      address: "www.youtube.com/watch?v=abc",
    })
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)

    // On the page itself, not folded away in the details
    const manual = links(page).getByRole("link", { name: /Handbuch DE/ })
    await expect(manual).toBeVisible()
    await expect(manual).toContainText("Anleitung · example.com")
    const video = links(page).getByRole("link", { name: /Video/ })
    await expect(video).toContainText("youtube.com")
    await expect(video).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abc",
    )
    await expect(video).toHaveAttribute("target", "_blank")
  })

  test("an address that isn't a web page is refused", async ({
    authenticatedPage: page,
  }) => {
    await startNewItem(page, uniqueName("Falscher Link"))
    await page.getByRole("button", { name: "Link hinzufügen" }).click()
    await fillLink(page, 1, { kind: "Datenblatt", address: "kein link" })
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

    await expect(page.getByText("Bitte eine Webadresse eingeben")).toBeVisible()
    await expect(page).toHaveURL(/\/items\/add/)
    await page.getByRole("button", { name: "Link 1 entfernen" }).click()
    await expect(page.getByLabel("Adresse", { exact: true })).toHaveCount(0)
  })

  test("older links without a kind get one from their name", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem(uniqueName("Alter Link"))
    await db
      .update(ItemTable)
      .set({
        links: [
          {
            name: "Bedienungsanleitung",
            url: "https://example.com/alt",
            type: "",
          },
        ],
      })
      .where(eq(ItemTable.id, id))

    await page.goto(`/i/${id}`)
    await expect(
      links(page).getByRole("link", { name: /Bedienungsanleitung/ }),
    ).toContainText("Anleitung · example.com")

    await page.goto(`/items/add?itemId=${id}`)
    await expect(page.getByLabel("Art")).toHaveValue("manual")
  })

  test("an item without links shows no links", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem(uniqueName("Ohne Links"))
    await page.goto(`/i/${id}`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(links(page)).toHaveCount(0)
  })
})
