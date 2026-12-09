import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { currentRequest, log } from "./log"
import { logPath, withRequestLog } from "./requestLog"

const spies = () => ({
  debug: vi.spyOn(log, "debug").mockImplementation(() => {}),
  info: vi.spyOn(log, "info").mockImplementation(() => {}),
  warn: vi.spyOn(log, "warn").mockImplementation(() => {}),
  error: vi.spyOn(log, "error").mockImplementation(() => {}),
})
let logged: ReturnType<typeof spies>
beforeEach(() => {
  logged = spies()
})
afterEach(() => vi.restoreAllMocks())

const aRequest = (path: string, init?: RequestInit) =>
  new Request(`http://localhost${path}`, init)

describe("logPath", () => {
  it.each([
    ["/items?q=erika", "/items"],
    ["/i/379", "/i/379"],
    ["/users/abc12345", "/users/…"],
    ["/_serverFn/eyJmaWxlIjoiL3NyYy9hY3Rpb25zIn0", "/_serverFn/…"],
    ["/api/auth/callback/kanidm?code=secret", "/api/auth/callback/kanidm"],
    ["/reset/q8sK2mX91LpZr7TnVb3c", "/reset/…"],
  ])("%s becomes %s", (path, expected) => {
    expect(logPath(`http://localhost${path}`)).toBe(expected)
  })
})

describe("withRequestLog", () => {
  it("logs the request with the server functions it called", async () => {
    await withRequestLog(aRequest("/items?q=x"), async () => {
      currentRequest()?.functions.push("fetchItems")
      return new Response("ok")
    })
    expect(logged.info).toHaveBeenCalledWith("GET /items 200", {
      ms: expect.any(Number),
      functions: "fetchItems",
    })
  })

  it("logs images only for debugging, unless they fail", async () => {
    await withRequestLog(aRequest("/img/a.webp"), async () => new Response())
    expect(logged.info).not.toHaveBeenCalled()
    expect(logged.debug).toHaveBeenCalledOnce()
    await withRequestLog(
      aRequest("/img/b.webp"),
      async () => new Response(null, { status: 404 }),
    )
    expect(logged.info).toHaveBeenCalledOnce()
  })

  it("answers an unexpected error with the id it is logged under", async () => {
    const error = new Error("secret detail")
    let id: string | undefined
    const response = await withRequestLog(aRequest("/"), async () => {
      id = currentRequest()?.id
      throw error
    })
    expect(response.status).toBe(500)
    const body = await response.text()
    expect(id).toBeTruthy()
    expect(body).toContain(id)
    expect(body).not.toContain("secret")
    expect(logged.error).toHaveBeenCalledWith("Request failed", { error })
    expect(logged.warn).toHaveBeenCalledWith("GET / 500", expect.anything())
  })

  it("doesn't report a visitor who left as an error", async () => {
    const left = new AbortController()
    const request = aRequest("/", { signal: left.signal })
    const response = await withRequestLog(request, async () => {
      left.abort()
      throw request.signal.reason
    })
    expect(response.status).toBe(499)
    expect(logged.error).not.toHaveBeenCalled()
  })
})
