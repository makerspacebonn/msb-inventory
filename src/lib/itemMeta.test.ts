import { describe, expect, it } from "vitest"
import { itemMeta } from "./itemMeta"

const BASE_URL = "https://inventar.example"

function anItem(overrides: Partial<Parameters<typeof itemMeta>[0]> = {}) {
  return {
    id: 7,
    name: "Bohrmaschine",
    description: "Mit 18V Akku",
    imagePath: "drill.jpg",
    ...overrides,
  }
}

/** The content of a tag, by its property or name */
function content(meta: ReturnType<typeof itemMeta>, key: string) {
  return meta
    .filter((tag) => "content" in tag)
    .find((tag) => ("property" in tag ? tag.property : tag.name) === key)
    ?.content
}

describe("itemMeta", () => {
  it("describes the item with full URLs", () => {
    const meta = itemMeta(anItem(), BASE_URL)

    expect(meta).toContainEqual({ title: "Bohrmaschine | MSB Inventar" })
    expect(content(meta, "og:title")).toBe("Bohrmaschine")
    expect(content(meta, "og:description")).toBe("Mit 18V Akku")
    expect(content(meta, "og:url")).toBe(`${BASE_URL}/i/7`)
    expect(content(meta, "og:image")).toBe(`${BASE_URL}/img/items/drill.jpg`)
  })

  it("accepts a base URL with a trailing slash", () => {
    const meta = itemMeta(anItem(), `${BASE_URL}/`)
    expect(content(meta, "og:url")).toBe(`${BASE_URL}/i/7`)
  })

  it("escapes older picture names in the URL", () => {
    const meta = itemMeta(anItem({ imagePath: "alte säge #1.jpg" }), BASE_URL)
    expect(content(meta, "og:image")).toBe(
      `${BASE_URL}/img/items/alte%20s%C3%A4ge%20%231.jpg`,
    )
  })

  it("leaves out what the item doesn't have", () => {
    const meta = itemMeta(
      anItem({ description: " \n", imagePath: null }),
      BASE_URL,
    )
    expect(content(meta, "og:title")).toBe("Bohrmaschine")
    expect(content(meta, "description")).toBeUndefined()
    expect(content(meta, "og:description")).toBeUndefined()
    expect(content(meta, "og:image")).toBeUndefined()
    expect(content(meta, "twitter:card")).toBeUndefined()
  })

  it("leaves out URLs when the base URL isn't set", () => {
    const meta = itemMeta(anItem(), "")
    expect(content(meta, "og:title")).toBe("Bohrmaschine")
    expect(content(meta, "og:url")).toBeUndefined()
    expect(content(meta, "og:image")).toBeUndefined()
  })

  it("shortens a long description to one line of 200 characters", () => {
    const meta = itemMeta(
      anItem({ description: `Zeile 1\n\nZeile 2 ${"x".repeat(300)}` }),
      BASE_URL,
    )
    const description = content(meta, "og:description")
    expect(description).toMatch(/^Zeile 1 Zeile 2 x+…$/)
    expect(description).toHaveLength(200)
  })
})
