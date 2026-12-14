import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, startNewItem, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { uniqueName } from "../fixtures/names"
import { repeatRequest } from "../fixtures/repeatRequest"

// SEC-005: limits against misuse and runaway costs

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-small.jpg",
)

const isUpload = (request: { method(): string; postData(): string | null }) =>
  request.method() === "POST" && !!request.postData()?.includes("data:image")

async function searchByPhoto(page: Page) {
  await page.getByLabel("Foto für die Suche").setInputFiles(photo)
  await page.getByRole("button", { name: "Ganzes Foto" }).click()
}

test("a person's AI requests are limited, with a clear message", async ({
  memberPage: page,
}) => {
  // A member of its own: the user of the other AI tests would hit the limit
  await page.goto("/items/photo")
  const sent = page.waitForRequest(isUpload)
  await searchByPhoto(page)
  const request = await sent
  await expect(page.getByText("Erkannt:")).toBeVisible()

  await repeatRequest(page, request, 59)
  await searchByPhoto(page)
  await expect(page.getByRole("alert")).toHaveText(
    /^Du hast die KI sehr oft genutzt und dein Limit erreicht\. Bitte versuche es in .+ erneut\.$/,
  )
})

test("something that isn't an image can't be saved as a photo", async ({
  authenticatedPage: page,
}) => {
  await startNewItem(page, uniqueName("Kein Foto"))
  await page.getByLabel("Bild auswählen").setInputFiles(photo)
  const use = page
    .getByRole("dialog", { name: "Bild zuschneiden" })
    .getByRole("button", { name: "Nutzen" })
  await expect(use).toBeEnabled()
  await use.click()
  await expect(use).toHaveCount(0)

  // The browser only sends images; someone else might not
  const text = Buffer.from("<script>alert(1)</script>").toString("base64")
  await page.route("**/_serverFn/**", (route) =>
    isUpload(route.request())
      ? route.continue({
          postData: route
            .request()
            .postData()
            ?.replace(/(data:image\/\w+;base64,)[\w+/=]+/, `$1${text}`),
        })
      : route.continue(),
  )
  await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()

  await expect(
    page.getByText("Das ist kein Bild, das die App lesen kann."),
  ).toBeVisible()
  await expect(page).toHaveURL("/items/add")
})

test("a list can't be requested in arbitrary length", async ({ page }) => {
  // Scrolling loads more items, with a request that says how many
  const isPage = (url: string) => decodeURIComponent(url).includes("pageSize")
  const more = page.waitForResponse((response) => isPage(response.url()))
  await page.goto("/items")
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded()
  const response = await more
  expect(response.status()).toBe(200)

  // The same request again, only asking for more
  const url = decodeURIComponent(response.request().url())
  expect(url.match(/\b24\b/g)).toHaveLength(1)
  const headers = await response.request().allHeaders()
  const ask = (pageSize: number) =>
    page.request.get(encodeURI(url.replace(/\b24\b/, `${pageSize}`)), {
      headers: {
        accept: defined(headers.accept, "the accept header"),
        "x-tsr-serverfn": defined(
          headers["x-tsr-serverfn"],
          "the x-tsr-serverfn header",
        ),
      },
    })
  // A refusal has the status 200, too, so the content has to show it
  const normal = await (await ask(25)).text()
  expect(normal).toContain("locationName")
  const refused = await (await ask(100_000)).text()
  expect(refused).not.toContain("locationName")
  expect(refused).toMatch(/error/i)
})
