import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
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

  it("writes nothing for something that isn't an image", async () => {
    await expect(
      storeImage(dataUrl("fake-image"), "items", "faker"),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(fs.existsSync(path.join(saveDir, "items"))).toBe(false)
  })

  it("stops a person who uploads without end", async () => {
    const upload = dataUrl(await blank().png().toBuffer())
    const perHour = UPLOAD_LIMITS[0].count
    for (let i = 0; i < perHour; i++)
      await storeImage(upload, "items", "script")
    await expect(storeImage(upload, "items", "script")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    })
    expect(fs.readdirSync(path.join(saveDir, "items"))).toHaveLength(perHour)
    await expect(storeImage(upload, "items", "other")).resolves.toBeTruthy()
  })
})
