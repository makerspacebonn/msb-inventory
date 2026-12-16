import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { SMALL_PHONE } from "../fixtures/devices"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { seededLocation, seededLocationPage } from "../fixtures/records"

// UX-034. In production a proxy in front of the app rejects requests that
// are too large; here the tests answer saves the way it does
const TOO_LARGE = /^Das ist zu groß zum Speichern oder Hochladen\./

async function rejectSaves(page: Page) {
  await page.route("**/_serverFn/**", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 413,
          contentType: "text/html",
          body: "<html><h1>413 Request Entity Too Large</h1></html>",
        })
      : route.fallback(),
  )
  return () => page.unroute("**/_serverFn/**")
}

/** A photo made in the browser: left half red, right half blue */
async function twoColouredPhoto(page: Page, width: number, height: number) {
  const dataUrl = await page.evaluate(
    ({ w, h }) => {
      const canvas = document.createElement("canvas")
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("no 2D canvas")
      ctx.fillStyle = "rgb(255, 0, 0)"
      ctx.fillRect(0, 0, w / 2, h)
      ctx.fillStyle = "rgb(0, 0, 255)"
      ctx.fillRect(w / 2, 0, w / 2, h)
      return canvas.toDataURL("image/jpeg", 0.9)
    },
    { w: width, h: height },
  )
  return Buffer.from(
    defined(dataUrl.split(",")[1], "the photo's data"),
    "base64",
  )
}

async function choosePhoto(page: Page, buffer: Buffer) {
  await page
    .getByLabel("Bild auswählen")
    .setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer })
}

async function addPhoto(page: Page, buffer: Buffer) {
  await choosePhoto(page, buffer)
  const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
  const use = cropper.getByRole("button", { name: "Nutzen" })
  await expect(use).toBeEnabled()
  await use.click()
  await expect(cropper).toBeHidden()
}

/** The photo is a step of the place's page (UX-080) */
async function addLocationPhoto(page: Page, buffer: Buffer) {
  await page.getByRole("button", { name: "Foto hinzufügen" }).click()
  await addPhoto(page, buffer)
  await page.getByRole("button", { name: "Übernehmen" }).click()
}

test.describe("A save that is too large", () => {
  test("keeps a new location's input and says what to do", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Zu groß")
    await page.goto("/locations")
    await page.getByRole("button", { name: "Neuer Ort" }).click()
    await page.getByLabel("Name", { exact: true }).fill(name)
    await addLocationPhoto(page, await twoColouredPhoto(page, 400, 300))

    const allowSaves = await rejectSaves(page)
    await page.getByRole("button", { name: "Anlegen" }).click()

    await expect(page.getByText(TOO_LARGE)).toBeVisible()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
    await expect(page.getByRole("img", { name: "Foto des Orts" })).toBeVisible()

    await allowSaves()
    await page.getByRole("button", { name: "Anlegen" }).click()
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  })

  test("keeps a new location's marker and photo", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Zu groß mit Marker")
    // Werkbank 1 has an image, so a sublocation gets a marker on it
    await page.goto(await seededLocationPage("Werkbank 1"))
    await chooseMore(page, "Neuer Unterort")
    await page.getByLabel("Name", { exact: true }).fill(name)
    await addLocationPhoto(page, await twoColouredPhoto(page, 400, 300))
    await page.getByRole("button", { name: "Position markieren" }).click()
    await page
      .getByRole("button", { name: "Werkbank 1" })
      .click({ position: { x: 20, y: 20 } })
    await page.getByRole("button", { name: "Speichern", exact: true }).click()

    await rejectSaves(page)
    await page.getByRole("button", { name: "Anlegen" }).click()

    await expect(page.getByText(TOO_LARGE)).toBeVisible()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
    await expect(page.getByRole("img", { name: "Foto des Orts" })).toBeVisible()
    await expect(
      page.getByText('Position auf dem Bild von "Werkbank 1" markiert'),
    ).toBeVisible()
  })

  test("keeps the changes to a location", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(`/locations/${await seededLocation("Werkbank 2")}/edit`, {
      waitUntil: "networkidle",
    })
    await page.getByLabel("Beschreibung").fill("Nicht gespeichert")

    await rejectSaves(page)
    const save = page.getByRole("button", { name: "Speichern" })
    await save.click()

    await expect(page.getByText(TOO_LARGE)).toBeVisible()
    await expect(page.getByLabel("Beschreibung")).toHaveValue(
      "Nicht gespeichert",
    )
    await expect(save).toBeEnabled()
  })

  test("returns from choosing the location to the item's form", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(SMALL_PHONE)
    const name = uniqueName("Zu großes Item")
    await page.goto("/items/add")
    await page.getByLabel("Name", { exact: true }).fill(name)
    await addPhoto(page, await twoColouredPhoto(page, 400, 300))
    await page.getByRole("button", { name: "Weiter zum Ort" }).click()

    const allowSaves = await rejectSaves(page)
    await page.getByRole("button", { name: "Ohne Ort speichern" }).click()

    await expect(page.getByText(TOO_LARGE)).toBeInViewport()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
    await expect(page.getByRole("img", { name: "Bild 1 von 1" })).toBeVisible()

    await allowSaves()
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
  })
})

test.describe("A text that is too long", () => {
  test("is named at the item's field and can be shortened", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(SMALL_PHONE)
    const name = uniqueName("Langer Text")
    await page.goto("/items/add")
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByLabel("Beschreibung").fill("Wort ".repeat(10_001))
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

    await expect(
      page.getByText(
        "Zu lang: höchstens 50.000 Zeichen. Bitte kürze den Text.",
      ),
    ).toBeInViewport()
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)

    await page.getByLabel("Beschreibung").fill("Kurz")
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
  })

  test("is named when saving a location", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(`/locations/${await seededLocation("Werkbank 2")}/edit`, {
      waitUntil: "networkidle",
    })
    await page.getByLabel("Beschreibung").fill("Wort ".repeat(10_001))
    await page.getByRole("button", { name: "Speichern" }).click()

    await expect(
      page.getByText(
        "Die Beschreibung ist zu lang: höchstens 50.000 Zeichen. Bitte kürze den Text.",
      ),
    ).toBeVisible()
  })
})

test.describe("A photo", () => {
  test("larger than a phone's canvas is made smaller", async ({
    authenticatedPage: page,
  }) => {
    // iOS draws nothing on a canvas over 16,777,216 pixels, without an error
    await page.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage = function (
        this: CanvasRenderingContext2D,
        ...args: unknown[]
      ) {
        if (this.canvas.width * this.canvas.height > 16_777_216) return
        Reflect.apply(draw, this, args)
      } as typeof draw
    })
    await page.goto("/items/add")
    await addPhoto(page, await twoColouredPhoto(page, 5000, 4000))

    const pixels = await page
      .getByRole("img", { name: "Bild 1 von 1" })
      .evaluate(async (img: HTMLImageElement) => {
        await img.decode()
        const canvas = document.createElement("canvas")
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        const ctx = canvas.getContext("2d")
        if (!ctx) throw new Error("no 2D canvas")
        ctx.drawImage(img, 0, 0)
        const at = (x: number) =>
          Array.from(
            ctx.getImageData(canvas.width * x, canvas.height / 2, 1, 1).data,
          )
        return { width: canvas.width, left: at(0.25), right: at(0.75) }
      })

    expect(pixels.width).toBeLessThanOrEqual(1600)
    // Red on the left, blue on the right, as in the photo
    expect(pixels.left[0]).toBeGreaterThan(200)
    expect(pixels.left[2]).toBeLessThan(50)
    expect(pixels.right[0]).toBeLessThan(50)
    expect(pixels.right[2]).toBeGreaterThan(200)
  })

  test("that can't be opened is reported, the rest stays", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await page.getByLabel("Name", { exact: true }).fill("Bleibt stehen")
    await choosePhoto(page, Buffer.from("not an image"))

    await expect(
      page.getByText(/^Das Foto konnte nicht geöffnet werden\./),
    ).toBeVisible()
    await expect(
      page.getByRole("dialog", { name: "Bild zuschneiden" }),
    ).toHaveCount(0)
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(
      "Bleibt stehen",
    )
  })
})
