import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { newNonce, securityHeaders } from "./securityHeaders"

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp.split(";").map((part) => {
      const [name, ...values] = part.trim().split(/\s+/)
      return [defined(name, "directive"), values]
    }),
  )
}

describe("securityHeaders in production", () => {
  const headers = securityHeaders({ nonce: "abc123", production: true })
  const csp = directives(defined(headers["Content-Security-Policy"], "CSP"))

  it("allows only the app's own scripts and those carrying the nonce", () => {
    expect(csp.get("script-src")).toEqual([
      "'self'",
      "'nonce-abc123'",
      "'wasm-unsafe-eval'",
    ])
    expect(csp.get("object-src")).toEqual(["'none'"])
    expect(csp.get("base-uri")).toEqual(["'self'"])
  })

  it("loads content only from the app itself", () => {
    expect(csp.get("default-src")).toEqual(["'self'"])
    expect(csp.get("connect-src")).toEqual(["'self'"])
    // Photos from the camera, cropping and QR codes use data: and blob:
    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:"])
  })

  it("can't be embedded in other websites", () => {
    expect(csp.get("frame-ancestors")).toEqual(["'none'"])
    expect(headers["X-Frame-Options"]).toBe("DENY")
  })

  it("tells browsers to use HTTPS and not to guess content types", () => {
    expect(headers["Strict-Transport-Security"]).toMatch(/^max-age=\d{7,}/)
    expect(headers["X-Content-Type-Options"]).toBe("nosniff")
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin")
  })

  it("allows the camera only for the app itself", () => {
    expect(headers["Permissions-Policy"]).toContain("camera=(self)")
    expect(headers["Permissions-Policy"]).toContain("microphone=()")
  })
})

describe("securityHeaders in development", () => {
  // Vite injects inline scripts without a nonce, and dev runs over http
  const headers = securityHeaders({ nonce: "abc123", production: false })

  it("leaves out the content policy and HTTPS-only", () => {
    expect(headers["Content-Security-Policy"]).toBeUndefined()
    expect(headers["Strict-Transport-Security"]).toBeUndefined()
  })

  it("still protects against embedding and type guessing", () => {
    expect(headers["X-Frame-Options"]).toBe("DENY")
    expect(headers["X-Content-Type-Options"]).toBe("nosniff")
  })
})

describe("newNonce", () => {
  it("is unpredictable and safe to put into a header", () => {
    const nonces = new Set(Array.from({ length: 100 }, () => newNonce()))
    expect(nonces.size).toBe(100)
    for (const nonce of nonces) expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/)
  })
})
