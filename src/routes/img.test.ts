import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

// The router hands the handler an already-decoded splat: "/img/..%2fx"
// arrives as "../x". These are the shapes an attacker can produce.
// Created at load time: it.each tables are evaluated before beforeAll
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "imgroute-")))
let root: string
type Handler = (ctx: {
  params: { _splat?: string }
  request: Request
}) => Promise<Response>
let GET: Handler

// Whether visitors see locations is an admin setting in the database
// (PRIV-009); each test here says which way it is
const locationAccess = vi.hoisted(() => ({ allowed: true }))
vi.mock("@/src/lib/locationAccess", () => ({
  seesLocations: async () => locationAccess.allowed,
}))
// The real session check loads better-auth and the database client: cold,
// under the full parallel suite, that took over 5 s
vi.mock("@/src/lib/sessionAccess", () => ({
  sessionAccess: async () => ({ isLoggedIn: false }),
}))

beforeAll(async () => {
  root = path.join(tmp, "img")
  fs.mkdirSync(root)
  fs.mkdirSync(path.join(tmp, "img-old"))
  fs.writeFileSync(path.join(tmp, "secret.txt"), "secret")
  fs.writeFileSync(path.join(tmp, "img-old", "x.jpg"), "x")
  fs.symlinkSync(path.join(tmp, "secret.txt"), path.join(root, "escape.jpg"))
  for (const dir of ["items", "locations", "backups", ".cache/default/items"]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true })
  }
  fs.writeFileSync(path.join(root, "backups", "backup-1.zip"), "PK backup")
  fs.writeFileSync(path.join(root, "items", "page.html"), "<script>x</script>")
  fs.writeFileSync(path.join(root, "items", "logo.svg"), "<svg></svg>")
  fs.writeFileSync(path.join(root, "items", "noext"), "x")
  fs.writeFileSync(path.join(root, ".cache", "default", "items", "c.jpg"), "x")
  fs.writeFileSync(path.join(root, "loose.jpg"), "x")
  // Not decodable as an image: served as is, but still as an image
  fs.writeFileSync(path.join(root, "items", "broken.jpg"), "<html>x</html>")
  await sharp({
    create: { width: 4, height: 4, channels: 3, background: "blue" },
  })
    .png()
    .toFile(path.join(root, "locations", "b.PNG"))
  vi.stubEnv("SAVE_PATH", root)
  const mod = await import("./img.$")
  // biome-ignore lint/suspicious/noExplicitAny: reaching into the route's server handlers
  GET = (mod.Route.options as any).server.handlers.GET
})

afterAll(() => {
  vi.unstubAllEnvs()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe("GET /img/$ path containment", () => {
  it.each([
    ["../", "../secret.txt"],
    ["decoded %2e%2e/", "../../secret.txt"],
    ["decoded ..%2f", "..//secret.txt"],
    ["encoded backslash", "..\\secret.txt"],
    ["sibling dir with same prefix", "../img-old/x.jpg"],
    ["absolute path", path.join(tmp, "secret.txt")],
    ["symlink out of the root", "escape.jpg"],
    ["the root itself", "."],
  ])("returns 404 for %s", async (_label, splat) => {
    const res = await GET({
      params: { _splat: splat },
      request: new Request(`http://localhost/img/${encodeURIComponent(splat)}`),
    })
    expect(res.status).toBe(404)
    expect(await res.text()).not.toContain("secret")
  })

  it("caches under the resolved path when .. climbs out and back in", async () => {
    // Resolves to <root>/a.jpg; joined raw onto <root>/.cache/default/ it
    // would create a stray <root>/<tmp>/img/a.jpg instead
    await sharp({
      create: { width: 4, height: 4, channels: 3, background: "red" },
    })
      .jpeg()
      .toFile(path.join(root, "items", "a.jpg"))
    const splat = `../../${path.basename(tmp)}/img/items/a.jpg`
    const res = await GET({
      params: { _splat: splat },
      request: new Request("http://localhost/img/x"),
    })
    expect(res.status).toBe(200)
    expect(
      fs.existsSync(path.join(root, ".cache", "default", "items", "a.jpg")),
    ).toBe(true)
    expect(fs.readdirSync(tmp).sort()).toEqual(["img", "img-old", "secret.txt"])
  })
})

describe("GET /img/$ only serves uploaded images", () => {
  const get = (splat: string) =>
    GET({
      params: { _splat: splat },
      request: new Request(`http://localhost/img/${splat}`),
    })

  it.each([
    ["a backup archive", "backups/backup-1.zip"],
    ["an HTML file among the item images", "items/page.html"],
    ["an SVG file among the item images", "items/logo.svg"],
    ["a file without extension", "items/noext"],
    ["the resize cache", ".cache/default/items/c.jpg"],
    ["an image outside the image folders", "loose.jpg"],
  ])("returns 404 for %s", async (_label, splat) => {
    const res = await get(splat)
    expect(res.status).toBe(404)
  })

  it("serves item and location images with their type", async () => {
    const res = await get("locations/b.PNG")
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/png")
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff")
  })

  it("keeps location photos out of shared caches", async () => {
    const res = await get("locations/b.PNG")
    expect(res.headers.get("Cache-Control")).toMatch(/^private/)
  })

  it("refuses location photos, not item photos, when locations are hidden", async () => {
    locationAccess.allowed = false
    try {
      expect((await get("locations/b.PNG")).status).toBe(404)
      expect((await get("items/broken.jpg")).status).toBe(200)
    } finally {
      locationAccess.allowed = true
    }
  })

  it("serves an undecodable image as an image, never as HTML", async () => {
    const res = await get("items/broken.jpg")
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/jpeg")
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff")
  })
})
