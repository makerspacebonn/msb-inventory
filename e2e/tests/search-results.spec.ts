import { itemLink } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { addItem, addLocation } from "../fixtures/records"

// Search results as rows that say where things are, and a way out when
// nothing is found (UX-072)

/** A unique word and three items with it: placed, missing, without place */
async function threeItems() {
  const word = uniqueName("Zeile").split(" ")[1] ?? ""
  const room = await addLocation(uniqueName("Raum"))
  const box = await addLocation("Kiste 3", room)
  const placed = `Placed ${word}`
  const missing = `Missing ${word}`
  const loose = `Loose ${word}`
  await addItem({ name: placed, locationId: box })
  await addItem({ name: missing, locationId: box, missingSince: new Date() })
  await addItem({ name: loose })
  return { word, placed, missing, loose }
}

test("rows show the place and the status", async ({
  authenticatedPage: page,
}) => {
  const { word, placed, missing, loose } = await threeItems()
  await page.goto(`/items?q=${word}`)

  const rows = page.getByRole("list", { name: "Ergebnisse" })
  const row = (name: string) =>
    rows.getByRole("listitem").filter({ hasText: name })
  await expect(row(placed)).toContainText(/Raum .* › Kiste 3/)
  await expect(row(missing)).toContainText("Vermisst")
  await expect(row(loose)).toContainText("Kein Ort")

  await itemLink(page, placed).click()
  await expect(
    page.getByRole("heading", { level: 1, name: placed }),
  ).toBeVisible()
})

test("nothing found names the filters and offers a way out", async ({
  authenticatedPage: page,
}) => {
  const { word, missing } = await threeItems()
  await page.goto(`/items?q=${encodeURIComponent(`ist:leer ${word}`)}`)

  await expect(
    page.getByRole("heading", { name: "Mit diesen Filtern gibt es nichts." }),
  ).toBeVisible()
  await expect(page.getByText("Gefiltert nach: Leer.")).toBeVisible()

  await page
    .getByRole("link", { name: "Ohne Filter „Leer“: 3 Ergebnisse" })
    .click()
  await expect(itemLink(page, missing)).toBeVisible()
})

test("suggests tags with counts once there are more than a few results", async ({
  page,
}) => {
  const word = uniqueName("Vorschlag").split(" ")[1] ?? ""
  const tag = uniqueName("Etikett").replace(" ", "")
  for (let i = 0; i < 7; i++) {
    await addItem({ name: `Teil ${i} ${word}`, tags: i < 3 ? [tag] : [] })
  }
  await page.goto(`/items?q=${word}`)

  const narrow = page.getByRole("navigation", { name: "Eingrenzen" })
  await narrow
    .getByRole("link", {
      name: `Nach Schlagwort „${tag}“ eingrenzen, 3 Ergebnisse`,
    })
    .click()

  await expect(page.getByText(`3 Ergebnisse für „${word}“`)).toBeVisible()
  // Three results: few enough to look through, so no more suggestions
  await expect(narrow.getByRole("link")).toHaveCount(0)
  await expect(narrow.getByRole("button", { name: "Mehr…" })).toBeVisible()
})
