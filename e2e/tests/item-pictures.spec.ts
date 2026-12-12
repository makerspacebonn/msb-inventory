import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Locator, Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Two photos of different sizes: cropping keeps the size, so a picture's
// width tells which photo it is, also after saving
const fixtures = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures",
)
const large = { file: path.join(fixtures, "photo-search.jpg"), width: 120 }
const small = { file: path.join(fixtures, "photo-small.jpg"), width: 80 }

async function addPicture(page: Page, photo: { file: string }) {
  await page.getByLabel("Bild auswählen").setInputFiles(photo.file)
  const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
  // Enabled once the cropper has measured the image
  const use = cropper.getByRole("button", { name: "Nutzen" })
  await expect(use).toBeEnabled()
  await use.click()
  await expect(cropper).toBeHidden()
}

/**
 * Width of the file the picture shows. With `srcset`, `naturalWidth` is
 * scaled by the chosen width descriptor, so the file is loaded on its own
 */
/** On an item's page: opens its photos, which the small photo stands for */
async function openPhotos(page: Page, name: string): Promise<Locator> {
  await page.getByRole("button", { name: /Fotos? ansehen/ }).click()
  return page.getByRole("dialog", { name })
}

async function expectWidth(image: Locator, width: number) {
  await expect
    .poll(() =>
      image.evaluate(async (img: HTMLImageElement) => {
        if (!img.currentSrc) return 0
        const file = new Image()
        file.src = img.currentSrc
        await file.decode()
        return file.naturalWidth
      }),
    )
    .toBe(width)
}

async function startItem(page: Page, name: string) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
}

async function save(page: Page) {
  await page
    .getByRole("button", { name: /^(Ohne Ort erstellen|Speichern)$/ })
    .click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

test.describe("Several pictures per item", () => {
  test("saves the pictures in the chosen order, the main one first", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Pictures")
    await startItem(page, name)
    await addPicture(page, large)
    await addPicture(page, small)

    // The new picture is selected; make it the main one
    const pictures = page.getByRole("list", { name: "Bilder" })
    await expect(
      pictures.getByRole("button", { name: "Bild 2", pressed: true }),
    ).toBeVisible()
    await page
      .getByRole("group", { name: "Bild 2" })
      .getByRole("button", { name: "Als Hauptbild" })
      .click()
    await expect(
      pictures.getByRole("button", {
        name: "Bild 1 (Hauptbild)",
        pressed: true,
      }),
    ).toBeVisible()
    await expectWidth(page.getByRole("img", { name: "Bild 1 von 2" }), 80)

    await save(page)

    const photos = await openPhotos(page, name)
    const shown = photos.getByRole("img", { name, exact: true })
    await expectWidth(shown, small.width)
    await photos.getByRole("button", { name: "Foto 2 zeigen" }).click()
    await expectWidth(
      photos.getByRole("img", { name: `${name}, Bild 2` }),
      large.width,
    )
  })

  test("goes through the pictures full screen", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Browse Pictures")
    await startItem(page, name)
    await addPicture(page, large)
    await addPicture(page, small)
    await save(page)

    const photos = await openPhotos(page, name)
    const second = photos.getByRole("img", { name: `${name}, Bild 2` })
    await photos.getByRole("button", { name: "Nächstes Foto" }).click()
    await expect(second).toBeVisible()
    await photos.getByRole("button", { name: "Nächstes Foto" }).click()
    const first = photos.getByRole("img", { name, exact: true })
    await expect(first).toBeVisible()

    // Swiping to the left shows the next one
    const box = await first.boundingBox()
    if (!box) throw new Error("no picture")
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width - 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + 20, y, { steps: 5 })
    await page.mouse.up()
    await expect(second).toBeVisible()

    await page.keyboard.press("ArrowLeft")
    await expect(first).toBeVisible()
  })

  test("removes a picture of a saved item", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Remove Picture")
    await startItem(page, name)
    await addPicture(page, large)
    await addPicture(page, small)
    const itemPath = await save(page)

    // The saved pictures come back into the form in their order
    await page.goto(`/items/add?itemId=${itemPath.split("/").at(-1)}`)
    const main = page.getByRole("img", { name: "Bild 1 von 2" })
    await expectWidth(main, large.width)
    await expect(page.getByText("Hauptbild", { exact: true })).toBeVisible()

    await page
      .getByRole("group", { name: "Bild 1" })
      .getByRole("button", { name: "Entfernen" })
      .click()
    await expectWidth(page.getByRole("img", { name: "Bild 1 von 1" }), 80)
    await save(page)

    const photos = await openPhotos(page, name)
    await expectWidth(photos.getByRole("img", { name, exact: true }), 80)
    // A single picture needs no way to the next one
    await expect(
      photos.getByRole("button", { name: "Nächstes Foto" }),
    ).toHaveCount(0)
  })

  test("loads a small preview first, the full picture when opened", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Picture Sizes")
    await startItem(page, name)
    await addPicture(page, large)
    await addPicture(page, small)
    await save(page)

    // The page shows a small version of the main picture, loaded first
    const preview = page.getByRole("img", { name, exact: true })
    await expect(preview).toHaveAttribute("fetchpriority", "high")
    // Its space is known before it loads, so the page doesn't jump
    await expect(preview).toHaveAttribute("width", "88")
    await expect(preview).toHaveAttribute("height", "88")
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.currentSrc))
      .toMatch(/\/img\/items\/[^/?]+\?size=s$/)

    // Full screen, zoomed in, it needs every pixel there is
    const photos = await openPhotos(page, name)
    const full = photos.getByRole("img", { name, exact: true })
    await expectWidth(full, large.width)
    await expect
      .poll(() => full.evaluate((img: HTMLImageElement) => img.currentSrc))
      .toMatch(/\/img\/items\/[^/?]+$/)
  })

  test("takes at most six pictures", async ({ authenticatedPage: page }) => {
    await startItem(page, uniqueName("Six Pictures"))
    const add = page.getByRole("button", { name: "Bild hinzufügen" })

    await addPicture(page, large)
    for (let i = 2; i <= 6; i++) {
      await expect(add).toBeVisible()
      await addPicture(page, small)
    }

    await expect(
      page.getByRole("list", { name: "Bilder" }).getByRole("listitem"),
    ).toHaveCount(6)
    await expect(add).toHaveCount(0)
    await expect(page.getByText("Höchstens 6 Bilder")).toBeVisible()
  })

  test("sends all pictures to the AI analysis", async ({
    authenticatedPage: page,
  }) => {
    await startItem(page, uniqueName("AI Pictures"))
    await addPicture(page, large)
    await addPicture(page, small)

    const request = page.waitForRequest(
      (r) => r.method() === "POST" && !!r.postData()?.includes("data:image"),
    )
    await page.getByRole("button", { name: "KI-Analyse starten" }).click()

    const body = (await request).postData() ?? ""
    expect(body.match(/data:image\//g)).toHaveLength(2)
    await expect(page.getByText("KI-Analyse abgeschlossen")).toBeVisible()
  })
})

test.describe("Link preview of an item", () => {
  // Chat apps read the HTML from the server, without login or JavaScript
  test("has the item's name and main picture", async ({
    authenticatedPage: page,
    playwright,
    baseURL,
  }) => {
    const name = uniqueName("Link Preview")
    await startItem(page, name)
    await addPicture(page, small)
    const itemPath = await save(page)

    const visitor = await playwright.request.newContext({ baseURL })
    const html = await (await visitor.get(itemPath)).text()
    const property = (key: string) =>
      html.match(new RegExp(`<meta property="${key}" content="([^"]*)"`))?.[1]

    expect(property("og:title")).toBe(name)
    const imageUrl = property("og:image") ?? ""
    expect(imageUrl).toMatch(/^https?:\/\/.+\/img\/items\/.+/)
    const image = await visitor.get(imageUrl)
    expect(image.status()).toBe(200)
    expect(image.headers()["content-type"]).toMatch(/^image\//)
    await visitor.dispose()
  })
})
