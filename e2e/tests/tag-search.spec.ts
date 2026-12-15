import { expect, test } from "@playwright/test"
import {
  activeFilters,
  itemLink,
  openMoreFilters,
  searchFor,
  searchQuery,
} from "../fixtures/app"
import { uniqueName, uniqueWord } from "../fixtures/names"
import { addItem, seededItemPage } from "../fixtures/records"

// Seed data: the tag "Elektro" is only on "Bohrmaschine Makita"
// and "Akkuschrauber Bosch" ("Elektronik" is a different tag). The tag
// "Schrauben" is on "Akkuschrauber Bosch" and "Schraubenset M3"; of these,
// only the Akkuschrauber also has "Werkzeug".

test.describe("Search by tags", () => {
  test("clicking an item's tag shows all items with that tag", async ({
    page,
  }) => {
    await page.goto(await seededItemPage("Bohrmaschine Makita"))

    await page.getByRole("link", { name: "Elektro", exact: true }).click()

    await searchQuery(page).toBe('tag:"Elektro"')
    await expect(
      activeFilters(page).getByText("Schlagwort „Elektro“"),
    ).toBeVisible()
    await expect(page.getByText("2 Ergebnisse", { exact: true })).toBeVisible()
    await expect(itemLink(page, "Bohrmaschine Makita")).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toBeVisible()
  })

  test("clicking a further tag narrows the results to items with all tags", async ({
    page,
  }) => {
    await searchFor(page, "tag:Schrauben")
    await expect(page.getByText("2 Ergebnisse", { exact: true })).toBeVisible()

    // Two results are few enough for no suggestions; "Mehr…" has all tags
    const more = await openMoreFilters(page)
    await more
      .getByRole("link", { name: /^Nach Schlagwort „Werkzeug“ eingrenzen/ })
      .click()

    await searchQuery(page).toBe('tag:"Schrauben" tag:"Werkzeug"')
    await expect(
      activeFilters(page).getByText("Schlagwort „Werkzeug“"),
    ).toBeVisible()
    await expect(page.getByText("1 Ergebnis", { exact: true })).toBeVisible()
    await expect(itemLink(page, "Akkuschrauber Bosch")).toBeVisible()
    await expect(itemLink(page, "Schraubenset M3")).toHaveCount(0)
  })

  test("removes one tag filter", async ({ page }) => {
    await searchFor(page, 'tag:"Schrauben" tag:"Werkzeug"')
    await expect(page.getByText("1 Ergebnis", { exact: true })).toBeVisible()

    await page
      .getByRole("link", { name: "Filter Schlagwort „Werkzeug“ entfernen" })
      .click()

    await searchQuery(page).toBe('tag:"Schrauben"')
    await expect(
      activeFilters(page).getByText("Schlagwort „Werkzeug“"),
    ).toHaveCount(0)
    await expect(
      activeFilters(page).getByText("Schlagwort „Schrauben“"),
    ).toBeVisible()
    await expect(itemLink(page, "Schraubenset M3")).toBeVisible()
  })

  test("resets all filters at once and keeps the search text", async ({
    page,
  }) => {
    await searchFor(page, 'cat:"Elektrowerkzeug" tag:Schrauben Akkuschrauber')
    await expect(
      activeFilters(page).getByText("Schlagwort „Schrauben“"),
    ).toBeVisible()

    await page.getByRole("link", { name: "Filter zurücksetzen" }).click()

    await searchQuery(page).toBe("Akkuschrauber")
    await expect(activeFilters(page)).toHaveCount(0)
    await expect(itemLink(page, "Akkuschrauber Bosch")).toBeVisible()
  })
})

// UX-061: in a free-text search, tags count like the words of the name and
// description. Each test uses made-up words of its own
test.describe("Tags in a free-text search", () => {
  test("finds an item by the plural of its tag", async ({ page }) => {
    const word = uniqueWord("Zq")
    const name = uniqueName("Werkbankzubehör für die Holzwerkstatt")
    await addItem({ name, tags: [`${word}batterie`] })

    await searchFor(page, `${word}batterien`)

    await expect(page.getByText(/^1 Ergebnis für/)).toBeVisible()
    await expect(itemLink(page, name)).toBeVisible()
  })

  test("finds an item by words from its name and its tags together", async ({
    page,
  }) => {
    const inName = uniqueWord("Zq")
    const inTag = uniqueWord("Zq")
    const name = `Werkbankzubehör für die Holzwerkstatt ${inName}`
    await addItem({ name, tags: [inTag] })

    await searchFor(page, `${inName} ${inTag}`)

    await expect(page.getByText(/^1 Ergebnis für/)).toBeVisible()
    await expect(itemLink(page, name)).toBeVisible()
  })

  test("ranks an item tagged with the word above one that mentions it in passing", async ({
    page,
  }) => {
    const word = uniqueWord("Zq")
    const tagged = uniqueName("Werkbankzubehör")
    const mentioned = uniqueName("Regalordnung")
    await addItem({
      name: mentioned,
      description: `Liegt im Regal gleich neben dem ${word}, ganz unten links`,
    })
    await addItem({ name: tagged, tags: [word] })

    await searchFor(page, word)

    await expect(itemLink(page, tagged)).toBeVisible()
    await expect(itemLink(page, mentioned)).toBeVisible()
    const order = await page
      .getByRole("main")
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.textContent ?? ""))
    const position = (name: string) =>
      order.findIndex((text) => text.includes(name))
    expect(position(tagged)).toBeLessThan(position(mentioned))
  })
})
