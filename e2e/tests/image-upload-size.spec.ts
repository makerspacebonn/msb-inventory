import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { uniqueName } from "../fixtures/names"

// The production proxy rejects requests over 1 MB (413). Here nothing sits
// in front of the app, so the test checks the size of the request itself
const PROXY_LIMIT_BYTES = 1024 * 1024

/**
 * A phone-sized photo full of detail (random pixels), made in the browser:
 * the worst case for JPEG, far over the limit at full size
 */
async function detailedPhoto(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 3000
    canvas.height = 2250
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("no 2D canvas")
    const pixels = ctx.createImageData(canvas.width, canvas.height)
    for (let i = 0; i < pixels.data.length; i++) {
      pixels.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256)
    }
    ctx.putImageData(pixels, 0, 0)
    return canvas.toDataURL("image/jpeg", 0.95)
  })
  return Buffer.from(
    defined(dataUrl.split(",")[1], "the photo's data"),
    "base64",
  )
}

test("a detailed photo as location image stays under the upload limit", async ({
  authenticatedPage: page,
}) => {
  test.setTimeout(30_000)
  await page.goto("/locations")
  const photo = await detailedPhoto(page)
  expect(photo.length).toBeGreaterThan(PROXY_LIMIT_BYTES)

  const name = uniqueName("Volles Regal")
  await page.getByRole("button", { name: "Neuer Ort" }).click()
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByRole("button", { name: "Foto hinzufügen" }).click()
  await page
    .getByLabel("Bild auswählen")
    .setInputFiles({ name: "regal.jpg", mimeType: "image/jpeg", buffer: photo })
  const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
  await expect(cropper.getByRole("button", { name: "Nutzen" })).toBeEnabled()
  await cropper.getByRole("button", { name: "Nutzen" }).click()
  await expect(cropper).toBeHidden()
  await page.getByRole("button", { name: "Übernehmen" }).click()

  const saved = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().includes("/_serverFn/"),
  )
  await page.getByRole("button", { name: "Anlegen" }).click()
  const request = await saved
  expect(request.postDataBuffer()?.length ?? 0).toBeLessThan(PROXY_LIMIT_BYTES)
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
})
