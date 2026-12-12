import { describe, expect, it } from "vitest"
import { imageUrl, responsiveImage } from "./imageUrls"

describe("imageUrl", () => {
  it.each([
    ["s", "/img/items/a.jpg?size=s"],
    ["m", "/img/items/a.jpg?size=m"],
    ["full", "/img/items/a.jpg"],
  ] as const)("size %s → %s", (size, url) => {
    expect(imageUrl("items", "a.jpg", size)).toBe(url)
  })

  it("defaults to the full size", () => {
    expect(imageUrl("locations", "b.png")).toBe("/img/locations/b.png")
  })
})

describe("responsiveImage", () => {
  it("offers every size with its width, smallest first", () => {
    expect(responsiveImage("locations", "b.png", "50vw")).toEqual({
      src: "/img/locations/b.png?size=m",
      srcSet:
        "/img/locations/b.png?size=s 200w, /img/locations/b.png?size=m 600w, /img/locations/b.png 1000w",
      sizes: "50vw",
    })
  })
})
