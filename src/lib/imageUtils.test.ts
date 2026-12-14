import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { shrinkImage } from "./imageShrink"
import { MAX_IMAGE_SIDE } from "./imageSize"
import { MAX_UPLOAD_BYTES, readImageUpload, storeImage } from "./imageUtils"
import { UPLOAD_LIMITS } from "./usageLimits"

const blank = (width = 4, height = 3) =>
  sharp({ create: { width, height, channels: 3, background: "#804020" } })

const dataUrl = (content: Buffer | string, type = "image/jpeg") =>
  `data:${type};base64,${Buffer.from(content).toString("base64")}`

describe("readImageUpload", () => {
  it.each([
    ["jpeg", "jpg"],
    ["png", "png"],
    ["webp", "webp"],
    ["gif", "gif"],
  ] as const)("accepts a %s", async (format, extension) => {
    const image = await blank().toFormat(format).toBuffer()
    const upload = await readImageUpload(dataUrl(image, `image/${format}`))
    expect(upload.extension).toBe(extension)
    expect(upload.buffer.equals(image)).toBe(true)
  })

  it("goes by the content, not by the claimed type", async () => {
    const png = await blank().png().toBuffer()
    expect((await readImageUpload(dataUrl(png, "image/jpeg"))).extension).toBe(
      "png",
    )
  })

  it.each([
    ["text claiming to be a JPEG", dataUrl("<script>alert(1)</script>")],
    ["an SVG", dataUrl('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ["another type", dataUrl("<p>hi</p>", "text/html")],
    ["an address", "http://intern.example/photo.jpg"],
    ["a file name", "items/foo.jpg"],
    ["nothing", ""],
  ])("refuses %s", async (_what, upload) => {
    await expect(readImageUpload(upload)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })

  it("refuses a file that is too large", async () => {
    const image = await blank().jpeg().toBuffer()
    const padded = Buffer.concat([image, Buffer.alloc(MAX_UPLOAD_BYTES)])
    await expect(readImageUpload(dataUrl(padded))).rejects.toMatchObject({
      code: "TOO_LARGE",
    })
  })

  it("refuses a small file with a huge image", async () => {
    const huge = await blank(6000, 5000).png().toBuffer()
    expect(huge.length).toBeLessThan(MAX_UPLOAD_BYTES)
    await expect(readImageUpload(dataUrl(huge))).rejects.toMatchObject({
      code: "TOO_LARGE",
    })
  })
})

// OPS-007
describe("shrinkImage", () => {
  it.each([
    ["jpeg", 4032, 3024, [1600, 1200]],
    ["webp", 2000, 4000, [800, 1600]],
    ["png", 3000, 100, [1600, 53]],
  ] as const)(
    "scales a large %s down to the largest view",
    async (format, width, height, [w, h]) => {
      const image = await blank(width, height).toFormat(format).toBuffer()
      const shrunk = await shrinkImage(image)
      expect(shrunk).not.toBeNull()
      const meta = await sharp(shrunk ?? undefined).metadata()
      expect([meta.format, meta.width, meta.height]).toEqual([format, w, h])
    },
  )

  it("leaves images that are small enough as they are", async () => {
    const side = MAX_IMAGE_SIDE
    expect(
      await shrinkImage(await blank(side, side).jpeg().toBuffer()),
    ).toBeNull()
  })

  it("keeps GIFs, which would lose their animation", async () => {
    expect(await shrinkImage(await blank(2000, 10).gif().toBuffer())).toBeNull()
  })

  it("turns a photo upright and drops its EXIF data", async () => {
    // Stored sideways, shown upright: orientation 6 turns it by 90°
    const sideways = await blank(3200, 1600)
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer()
    const meta = await sharp(
      (await shrinkImage(sideways)) ?? undefined,
    ).metadata()
    expect([meta.width, meta.height, meta.orientation, meta.exif]).toEqual([
      800,
      1600,
      undefined,
      undefined,
    ])
  })
})

describe("storeImage", () => {
  let saveDir: string
  const originalSavePath = process.env.SAVE_PATH

  beforeEach(() => {
    saveDir = fs.mkdtempSync(path.join(os.tmpdir(), "msb-images-"))
    process.env.SAVE_PATH = saveDir
  })

  afterEach(() => {
    process.env.SAVE_PATH = originalSavePath
    fs.rmSync(saveDir, { recursive: true, force: true })
  })

  it("writes the image into its folder, creating the folder if needed", async () => {
    const image = await blank().png().toBuffer()
    const fileName = await storeImage(dataUrl(image), "locations", "writer")
    expect(fileName).toMatch(/\.png$/)
    const stored = fs.readFileSync(path.join(saveDir, "locations", fileName))
    expect(stored.equals(image)).toBe(true)
  })

  it("stores a photo larger than the app shows scaled down (OPS-007)", async () => {
    const image = await blank(4032, 3024).jpeg().toBuffer()
    const fileName = await storeImage(dataUrl(image), "items", "large")
    const meta = await sharp(path.join(saveDir, "items", fileName)).metadata()
    expect([meta.width, meta.height]).toEqual([1600, 1200])
  })

  it("writes nothing for something that isn't an image", async () => {
    await expect(
      storeImage(dataUrl("fake-image"), "items", "faker"),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(fs.existsSync(path.join(saveDir, "items"))).toBe(false)
  })

  it("stops a person who uploads without end", async () => {
    const upload = dataUrl(await blank().png().toBuffer())
    const perHour = defined(UPLOAD_LIMITS[0], "upload limit").count
    for (let i = 0; i < perHour; i++)
      await storeImage(upload, "items", "script")
    await expect(storeImage(upload, "items", "script")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    })
    expect(fs.readdirSync(path.join(saveDir, "items"))).toHaveLength(perHour)
    await expect(storeImage(upload, "items", "other")).resolves.toBeTruthy()
  })
})
