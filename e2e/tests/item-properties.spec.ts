import type { Page } from "@playwright/test"
import { activeFilters } from "../fixtures/app"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { PHONE } from "../fixtures/devices"
import { uniqueName, uniqueWord } from "../fixtures/names"
import { addItem } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Details only some items have, e.g. "Durchmesser: 6 mm" (UX-057)

/** Adds a property in the item form, as row `n` (from 1) */
async function addProperty(page: Page, n: number, name: string, value: string) {
  await page.getByRole("button", { name: "Eigenschaft hinzufügen" }).click()
  await page.getByLabel(`Name der Eigenschaft ${n}`).fill(name)
  await page.getByLabel(`Wert der Eigenschaft ${n}`).fill(value)
}

const details = (page: Page) =>
  page.locator("details").filter({ hasText: "Details" })

test.describe("Item properties", () => {
  test("properties entered in the form show on the item page and in the changelog", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Spiralbohrer")
    await startNewItem(page, name)
    await addProperty(page, 1, "Durchmesser", "6 mm")
    await addProperty(page, 2, "Länge", " 93 mm ")
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
    const itemUrl = page.url()

    // Readable without opening the details
    await expect(details(page)).toContainText(
      "Durchmesser: 6 mm · Länge: 93 mm",
    )
    await details(page).getByText("Details", { exact: true }).click()
    const properties = details(page).getByRole("region", {
      name: "Eigenschaften",
    })
    await expect(properties.getByRole("term")).toHaveText([
      "Durchmesser:",
      "Länge:",
    ])
    await expect(properties.getByRole("definition")).toHaveText([
      "6 mm",
      "93 mm",
    ])

    // Changed and removed in the form
    await page.getByRole("link", { name: "Bearbeiten" }).click()
    await page.getByLabel("Wert der Eigenschaft 1").fill("8 mm")
    await page.getByRole("button", { name: "Eigenschaft 2 entfernen" }).click()
    await page.getByRole("button", { name: "Speichern" }).click()
    await expect(page).toHaveURL(itemUrl)
    await expect(details(page)).toContainText("Durchmesser: 8 mm")
    await expect(details(page)).not.toContainText("Länge")

    await page.goto("/changelog")
    const change = page.getByTestId("changelog-entry").filter({
      has: page.getByRole("button", {
        name: new RegExp(`Geändert\\s*Item\\s*${name}`),
      }),
    })
    await change.getByRole("button").first().click()
    const diff = change.getByTestId("changelog-diff")
    await expect(diff).toContainText("Eigenschaften")
    await expect(diff).toContainText("Durchmesser: 6 mm, Länge: 93 mm")
    await expect(diff).toContainText("Durchmesser: 8 mm")
  })

  test("a property needs a name and a value, and each name only once", async ({
    authenticatedPage: page,
  }) => {
    await startNewItem(page, uniqueName("Laptop"))
    await addProperty(page, 1, "RAM", "8 GB")
    await addProperty(page, 2, "ram", "16 GB")
    await addProperty(page, 3, "Betriebssystem", "")
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

    await expect(page.getByText("Bitte einen Wert eingeben")).toBeVisible()
    await expect(
      page.getByText("Jede Eigenschaft nur einmal: ram"),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/items\/add/)
  })

  test("an item without properties looks as before", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem({
      name: uniqueName("Ohne Eigenschaften"),
      morestuff: "Notiz",
    })
    await page.goto(`/i/${id}`)
    await expect(details(page)).toContainText("Mit weiteren Infos")
    await details(page).getByText("Details", { exact: true }).click()
    await expect(page.getByRole("list", { name: "Eigenschaften" })).toHaveCount(
      0,
    )
  })

  test("many properties fit on a phone, on the page and in the form", async ({
    authenticatedPage: page,
  }) => {
    const id = await addItem({
      name: uniqueName("Oszilloskop"),
      properties: [
        { name: "Analoge Bandbreite", value: "100 MHz an allen vier Kanälen" },
        { name: "Abtastrate", value: "1 GSa/s" },
        { name: "Speichertiefe", value: "24 Mpts" },
      ],
    })
    await page.setViewportSize(PHONE)
    await page.goto(`/i/${id}`)
    await expect(details(page)).toContainText("Abtastrate: 1 GSa/s")
    expect(await tooSmall(page)).toEqual([])
    await details(page).getByText("Details", { exact: true }).click()
    expect(await tooSmall(page)).toEqual([])

    await page.getByRole("link", { name: "Bearbeiten" }).click()
    await expect(page.getByLabel("Name der Eigenschaft 3")).toHaveValue(
      "Speichertiefe",
    )
    expect(await tooSmall(page)).toEqual([])
  })

  test("names and values other items have are suggested while typing", async ({
    authenticatedPage: page,
  }) => {
    // A name of the test's own, so other tests' properties don't interfere
    const name = uniqueName("Gewinde")
    for (const value of ["M4", "M6", "M6", "M3"]) {
      await addItem({
        name: uniqueName("Schraube"),
        properties: [{ name, value }],
      })
    }
    await startNewItem(page, uniqueName("Neue Schraube"))
    await page.getByRole("button", { name: "Eigenschaft hinzufügen" }).click()

    // Typed differently, chosen in its spelling
    await page.getByLabel("Name der Eigenschaft 1").fill(name.toLowerCase())
    await page
      .getByRole("listbox", { name: "Namen anderer Items" })
      .getByRole("option", { name, exact: true })
      .click()
    await expect(page.getByLabel("Name der Eigenschaft 1")).toHaveValue(name)

    // Its values, the most used first
    await page.getByLabel("Wert der Eigenschaft 1").focus()
    await expect(
      page
        .getByRole("listbox", { name: "Werte anderer Items" })
        .getByRole("option"),
    ).toHaveText(["M6", "M3", "M4"])
    await page.getByLabel("Wert der Eigenschaft 1").press("ArrowDown")
    await page.getByLabel("Wert der Eigenschaft 1").press("Enter")
    await expect(page.getByLabel("Wert der Eigenschaft 1")).toHaveValue("M3")

    // A name already entered isn't offered for the next row
    await page.getByRole("button", { name: "Eigenschaft hinzufügen" }).click()
    await page.getByLabel("Name der Eigenschaft 2").fill(name.toLowerCase())
    await expect(
      page.getByRole("listbox", { name: "Namen anderer Items" }),
    ).toHaveCount(0)
  })

  test("the search finds items by their properties, and a property shows all items with it", async ({
    authenticatedPage: page,
  }) => {
    // Words of the test's own, so other items don't interfere
    const value = `${uniqueWord()} mm`
    const name = uniqueName("Bohrer")
    const same = uniqueName("Bohrer")
    const other = uniqueName("Bohrer")
    for (const [item, diameter] of [
      [name, value],
      [same, value],
      [other, `${uniqueWord()} mm`],
    ] as const) {
      await addItem({
        name: item,
        properties: [{ name: "Durchmesser", value: diameter }],
      })
    }

    await page.goto(
      `/items?q=${encodeURIComponent(defined(value.split(" ")[0], "the word"))}`,
    )
    const results = page.getByRole("main").getByRole("link")
    await expect(results.filter({ hasText: name })).toHaveCount(1)
    await expect(results.filter({ hasText: same })).toHaveCount(1)
    await expect(results.filter({ hasText: other })).toHaveCount(0)

    await results.filter({ hasText: name }).first().click()
    await details(page).getByText("Details", { exact: true }).click()
    await details(page).getByRole("link", { name: value }).click()

    await expect(page).toHaveURL(/\/items\?q=/)
    await expect(
      activeFilters(page).getByText(`Eigenschaft „Durchmesser: ${value}“`),
    ).toBeVisible()
    await expect(page.getByText("2 Ergebnisse")).toBeVisible()
    await expect(page.getByRole("main").getByText(other)).toHaveCount(0)
  })
})
