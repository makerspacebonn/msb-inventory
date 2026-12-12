import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { shrinkStoredImages } from "./imageShrink"

// OPS-007: shrinking the images stored before uploads were shrunk

const image = (width: number, height: number) =>
  sharp({
    create: { width, height, channels: 3, background: "#406080" },
  })
    .jpeg()
    .toBuffer()

describe("shrinkStoredImages", () => {
  let root: string
  let items: string
  let large: Buffer
  let small: Buffer

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "msb-shrink-"))
    items = path.join(root, "items")
    fs.mkdirSync(items)
    large = await image(4000, 3000)
    small = await image(800, 600)
    fs.writeFileSync(path.join(items, "large.jpg"), large)
    fs.writeFileSync(path.join(items, "small.jpg"), small)
    fs.writeFileSync(path.join(items, "broken.jpg"), "not an image")
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  const folders = () => [items, path.join(root, "locations")]
  const read = (name: string) => fs.readFileSync(path.join(items, name))

  it("only reports without --apply", async () => {
    const report = await shrinkStoredImages(folders(), false)
    expect(report).toMatchObject({ checked: 3, shrunk: 1 })
    expect(report.bytesAfter).toBeLessThan(report.bytesBefore)
    expect(read("large.jpg").equals(large)).toBe(true)
  })

  it("shrinks large images under their own name and leaves the rest", async () => {
    await shrinkStoredImages(folders(), true)
    const meta = await sharp(read("large.jpg")).metadata()
    expect([meta.width, meta.height]).toEqual([1600, 1200])
    expect(read("small.jpg").equals(small)).toBe(true)
    expect(read("broken.jpg").toString()).toBe("not an image")
    expect(fs.readdirSync(items).sort()).toEqual([
      "broken.jpg",
      "large.jpg",
      "small.jpg",
    ])
  })

  it("changes nothing when run a second time", async () => {
    await shrinkStoredImages(folders(), true)
    const once = read("large.jpg")
    expect(await shrinkStoredImages(folders(), true)).toMatchObject({
      shrunk: 0,
    })
    expect(read("large.jpg").equals(once)).toBe(true)
  })
})
