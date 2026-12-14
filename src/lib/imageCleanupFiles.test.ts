import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { listStoredImages, removeStoredImages } from "./imageCleanupFiles"

// OPS-004

describe("stored images", () => {
  let root: string
  const write = (relative: string, content = "x") => {
    const file = path.join(root, relative)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  const exists = (relative: string) => fs.existsSync(path.join(root, relative))

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "msb-cleanup-"))
    write("items/a.jpg", "12345")
    write("items/.a.jpg.tmp")
    write("locations/b.png")
    write("backups/backup.zip")
    write(".cache/small/items/a.jpg")
    write(".cache/medium/items/a.jpg")
    write(".cache/small/locations/b.png")
  })

  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  it("lists the images in the image folders only", async () => {
    const images = await listStoredImages(root)
    expect(
      images.map(({ folder, name, bytes }) => [folder, name, bytes]),
    ).toEqual([
      ["items", "a.jpg", 5],
      ["locations", "b.png", 1],
    ])
  })

  it("lists nothing when the folders don't exist yet", async () => {
    expect(await listStoredImages(path.join(root, "missing"))).toEqual([])
  })

  it("removes the images with their resized copies, and nothing else", async () => {
    const [a] = await listStoredImages(root)
    await removeStoredImages(root, [defined(a, "stored image")])
    expect(
      [
        "items/a.jpg",
        ".cache/small/items/a.jpg",
        ".cache/medium/items/a.jpg",
        "locations/b.png",
        ".cache/small/locations/b.png",
        "backups/backup.zip",
      ].map(exists),
    ).toEqual([false, false, false, true, true, true])
  })
})
