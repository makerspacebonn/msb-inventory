import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  exceedsSide,
  imageContentType,
  imageHeaders,
  isLocationImage,
  resizedCachePath,
} from "./imagePaths"

const rel = (...parts: string[]) => parts.join(path.sep)

describe("imageContentType", () => {
  it.each([
    [rel("items", "a.jpg"), "image/jpeg"],
    [rel("items", "a.JPEG"), "image/jpeg"],
    [rel("locations", "b.png"), "image/png"],
    [rel("items", "c.webp"), "image/webp"],
    [rel("items", "d.gif"), "image/gif"],
  ])("serves %s as %s", (relativePath, type) => {
    expect(imageContentType(relativePath)).toBe(type)
  })

  it.each([
    ["a file outside the image folders", rel("backups", "x.jpg")],
    ["a backup archive", rel("backups", "2026.zip")],
    ["the resize cache", rel(".cache", "small", "items", "a.jpg")],
    ["a nested path", rel("items", "sub", "a.jpg")],
    ["a path that climbs out", rel("..", "items", "a.jpg")],
    ["a path that climbs back in", rel("items", "..", "items", "a.jpg")],
    ["a folder alone", "items"],
    ["a file in the root", "a.jpg"],
    ["a non-image file", rel("items", "notes.txt")],
    ["a file without extension", rel("items", "a")],
    ["an empty path", ""],
  ])("rejects %s", (_name, relativePath) => {
    expect(imageContentType(relativePath)).toBeNull()
  })
})

describe("isLocationImage", () => {
  it("is true only for files below the locations folder", () => {
    expect(isLocationImage(rel("locations", "a.jpg"))).toBe(true)
    expect(isLocationImage(rel("items", "a.jpg"))).toBe(false)
    expect(isLocationImage(rel("locations-old", "a.jpg"))).toBe(false)
    expect(isLocationImage("locations")).toBe(false)
  })
})

describe("imageHeaders", () => {
  it("lets shared caches keep item photos for a year", () => {
    expect(imageHeaders("image/png", false)).toEqual({
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000",
    })
  })

  it("keeps location photos out of shared caches", () => {
    expect(imageHeaders("image/jpeg", true)).toEqual({
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    })
  })
})

describe("resizedCachePath", () => {
  it.each([
    ["s", "small"],
    ["m", "medium"],
    ["full", "default"],
  ] as const)("puts size %s into the %s folder", (size, folder) => {
    expect(resizedCachePath("/save/.cache", size, rel("items", "a.jpg"))).toBe(
      path.join("/save/.cache", folder, "items", "a.jpg"),
    )
  })
})

describe("exceedsSide", () => {
  it.each([
    [{ width: 1200, height: 800 }, true],
    [{ width: 800, height: 1200 }, true],
    [{ width: 1000, height: 1000 }, false],
    [{ width: 10, height: 10 }, false],
    [{}, false],
    [{ width: 1001 }, true],
  ])("%o larger than 1000: %s", (dimensions, expected) => {
    expect(exceedsSide(dimensions, 1000)).toBe(expected)
  })
})
