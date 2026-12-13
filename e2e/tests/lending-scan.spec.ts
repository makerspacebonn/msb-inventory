import type { Browser, Page } from "@playwright/test"
import { and, eq, isNull } from "drizzle-orm"
import QRCode from "qrcode"
import { LendingTable } from "../../src/drizzle/schema"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { PHONE } from "../fixtures/devices"
import { announceFor, lendTo } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember, seededLocation } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Giving items back by scanning their labels (LEND-011). Only the camera is
// faked: it films a canvas showing real QR codes, which the page decodes

const db = openDatabase()

declare global {
  interface Window {
    showLabel: (image: string) => Promise<void>
  }
}

/** A camera that films whatever label `show` holds up */
async function fakeCamera(page: Page, allowed = true) {
  await page.addInitScript((allowed) => {
    const canvas = document.createElement("canvas")
    canvas.width = 480
    canvas.height = 480
    const context = canvas.getContext("2d") as CanvasRenderingContext2D
    let label: HTMLImageElement | null = null
    // Redrawn all the time: a canvas stream only sends frames on changes
    setInterval(() => {
      context.fillStyle = `rgb(255 255 ${250 + Math.round(Math.random() * 5)})`
      context.fillRect(0, 0, 480, 480)
      if (label) context.drawImage(label, 60, 60, 360, 360)
    }, 50)
    window.showLabel = (image) =>
      new Promise((resolve) => {
        const next = new Image()
        next.onload = () => {
          label = next
          resolve()
        }
        next.src = image
      })
    // The test app runs over http; a real one over https
    Object.defineProperty(window, "isSecureContext", { value: true })
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          if (!allowed) throw new DOMException("No", "NotAllowedError")
          return canvas.captureStream(20)
        },
      },
    })
  }, allowed)
}

async function show(page: Page, path: string) {
  const image = await QRCode.toDataURL(new URL(path, page.url()).href, {
    margin: 4,
  })
  await page.evaluate((image) => window.showLabel(image), image)
}

async function asMember(browser: Browser) {
  const member = await aMember()
  const context = await browser.newContext()
  await loginWithToken(context, member.token)
  const page = await context.newPage()
  await fakeCamera(page)
  return { member, page }
}

const notice = (page: Page) =>
  page.getByText(/kommt mit|ausgeliehen\.|abgeholt|kein Etikett/)

const isLent = async (itemId: number, userId: string) =>
  (await db.$count(
    LendingTable,
    and(
      eq(LendingTable.itemId, itemId),
      eq(LendingTable.userId, userId),
      isNull(LendingTable.returnedAt),
    ),
  )) > 0

test.describe("Returning by scanning labels", () => {
  test("scanned one after the other, given back together; others' stay", async ({
    browser,
  }) => {
    const { member, page } = await asMember(browser)
    const other = await aMember()
    const [beamer, cable, tent, drill] = [
      uniqueName("Beamer"),
      uniqueName("Kabel"),
      uniqueName("Zelt"),
      uniqueName("Bohrer"),
    ]
    const beamerId = await addItem(beamer)
    const cableId = await addItem(cable)
    const tentId = await addItem(tent)
    const drillId = await addItem(drill)
    await lendTo(member.id, beamerId, 2)
    await lendTo(member.id, cableId, -1)
    await announceFor(member.id, tentId, 2, 2)
    await lendTo(other.id, drillId, 2)

    await page.goto("/lendings")
    await page.getByRole("link", { name: "Per Scan zurückgeben" }).click()
    await expect(
      page.getByRole("heading", { name: "Per Scan zurückgeben" }),
    ).toBeVisible()
    const back = page.getByRole("region", { name: "Kommt zurück" })

    await show(page, `/i/${beamerId}`)
    await expect(notice(page)).toHaveText(`${beamer} kommt mit.`)
    await expect(back.getByRole("listitem")).toHaveCount(1)

    // Someone else's: told so, not collected
    await show(page, `/i/${drillId}`)
    await expect(notice(page)).toHaveText(
      `${drill} hast nicht du ausgeliehen. Es bleibt, wie es ist.`,
    )
    // Announced, not picked up yet
    await show(page, `/i/${tentId}`)
    await expect(notice(page)).toHaveText(
      `${tent} hast du noch nicht abgeholt.`,
    )
    // A location's label
    await show(page, `/l/${await seededLocation("Werkstatt")}`)
    await expect(notice(page)).toHaveText(
      "Das ist kein Etikett aus dem Inventar.",
    )
    // Seen again: still once in the list
    await show(page, `/i/${beamerId}`)
    await expect(back.getByRole("listitem")).toHaveCount(1)
    await show(page, `/i/${cableId}`)
    await expect(notice(page)).toHaveText(`${cable} kommt mit.`)
    await expect(back.getByRole("listitem")).toHaveCount(2)

    await back.getByRole("button", { name: "Alle 2 zurückgeben" }).click()
    await expect(page).toHaveURL("/lendings")
    await expect(page.getByText("Danke, 2 zurückgegeben")).toBeVisible()
    expect(await isLent(beamerId, member.id)).toBe(false)
    expect(await isLent(cableId, member.id)).toBe(false)
    expect(await isLent(tentId, member.id)).toBe(true) // still announced
    expect(await isLent(drillId, other.id)).toBe(true)
  })

  test("a lending admin takes back anyone's items by scanning", async ({
    browser,
  }) => {
    const admin = await aMember({ canManageLendings: true })
    const context = await browser.newContext()
    await loginWithToken(context, admin.token)
    const page = await context.newPage()
    await fakeCamera(page)
    const member = await aMember()
    const [mic, stand, idle] = [
      uniqueName("Mikro"),
      uniqueName("Ständer"),
      uniqueName("Lupe"),
    ]
    const micId = await addItem(mic)
    const standId = await addItem(stand)
    const idleId = await addItem(idle)
    await lendTo(member.id, micId, 2)
    const kita = uniqueName("Kita")
    await db.insert(LendingTable).values({
      itemId: standId,
      externalName: kita,
      externalContact: "0228 1",
      startedAt: new Date(Date.now() - 86_400_000),
      dueAt: new Date(Date.now() + 86_400_000),
    })

    await page.goto("/lendings/all")
    await page.getByRole("link", { name: "Per Scan zurücknehmen" }).click()
    const back = page.getByRole("region", { name: "Kommt zurück" })
    await show(page, `/i/${idleId}`)
    await expect(notice(page)).toHaveText(
      `${idle} ist gerade nicht ausgeliehen.`,
    )
    await show(page, `/i/${micId}`)
    await expect(notice(page)).toHaveText(`${mic} kommt mit.`)
    await show(page, `/i/${standId}`)
    await expect(notice(page)).toHaveText(`${stand} kommt mit.`)
    await expect(back.getByRole("listitem")).toHaveCount(2)
    // Who had it, to hand it over to the right shelf or person
    await expect(
      back.getByRole("listitem").filter({ hasText: stand }),
    ).toContainText(`Bei ${kita} (extern)`)

    await back.getByRole("button", { name: "Alle 2 zurücknehmen" }).click()
    await expect(page).toHaveURL("/lendings/all")
    await expect(page.getByText("Danke, 2 zurückgenommen")).toBeVisible()
    expect(await isLent(micId, member.id)).toBe(false)
    expect(
      await db.$count(
        LendingTable,
        and(eq(LendingTable.itemId, standId), isNull(LendingTable.returnedAt)),
      ),
    ).toBe(0)
  })

  test("members can't take back by scanning", async ({ browser }) => {
    const { page } = await asMember(browser)
    await page.goto("/lendings/all/scan")
    await expect(
      page.getByText("Dafür brauchst du das Recht, Ausleihen zu verwalten."),
    ).toBeVisible()
  })

  test("a wrong scan is taken out before giving back", async ({ browser }) => {
    const { member, page } = await asMember(browser)
    const keep = uniqueName("Akkuschrauber")
    const keepId = await addItem(keep)
    await lendTo(member.id, keepId, 2)
    await page.goto("/lendings/scan")
    await show(page, `/i/${keepId}`)
    const back = page.getByRole("region", { name: "Kommt zurück" })
    await back.getByRole("button", { name: `${keep} herausnehmen` }).click()
    await expect(back).toHaveCount(0)
    expect(await isLent(keepId, member.id)).toBe(true)
  })

  test("without the camera allowed, it says how to allow it", async ({
    browser,
  }) => {
    const member = await aMember()
    await lendTo(member.id, await addItem(uniqueName("Lampe")), 2)
    const context = await browser.newContext()
    await loginWithToken(context, member.token)
    const page = await context.newPage()
    await fakeCamera(page, false)
    await page.goto("/lendings/scan")
    await expect(page.getByRole("alert")).toContainText(
      "Die Kamera ist nicht erlaubt.",
    )
  })

  test("over plain http, it says the camera needs https", async ({
    browser,
  }) => {
    const member = await aMember()
    await lendTo(member.id, await addItem(uniqueName("Lupe")), 2)
    const context = await browser.newContext()
    await loginWithToken(context, member.token)
    const page = await context.newPage()
    await page.goto("/lendings/scan")
    await expect(page.getByRole("alert")).toContainText(
      "Die Kamera geht nur über eine sichere Verbindung (https).",
    )
  })

  test("fits a phone (375 px)", async ({ browser }) => {
    const { member, page } = await asMember(browser)
    const name = uniqueName(
      "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz",
    )
    const itemId = await addItem(name)
    await lendTo(member.id, itemId, 2)
    await page.setViewportSize(PHONE)
    await page.goto("/lendings/scan")
    await show(page, `/i/${itemId}`)
    await expect(
      page.getByRole("region", { name: "Kommt zurück" }).getByRole("listitem"),
    ).toHaveCount(1)
    expect(await tooSmall(page)).toEqual([])
  })
})
