import { afterEach, describe, expect, it, vi } from "vitest"
import { AppError } from "@/src/lib/errors"
import { errorMiddleware } from "./errorMiddleware"

type ServerFn = (ctx: {
  next: () => Promise<unknown>
  serverFnMeta: { name: string; filename: string }
}) => Promise<unknown>
// biome-ignore lint/suspicious/noExplicitAny: reaching into the middleware's server function
const run = (errorMiddleware.options as any).server as ServerFn
const meta = { name: "fetchItem", filename: "src/actions/itemActions.ts" }

afterEach(() => vi.restoreAllMocks())

describe("errorMiddleware", () => {
  it("logs an unexpected error under the id the user gets", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const original = new Error("Failed query: select 1")

    const thrown = await run({
      next: () => Promise.reject(original),
      serverFnMeta: meta,
    }).catch((e) => e)

    expect(thrown).toBeInstanceOf(AppError)
    const { errorId } = thrown as AppError
    expect(errorId).toBeTruthy()
    expect(log).toHaveBeenCalledOnce()
    const [line, logged] = log.mock.calls[0]
    expect(line).toContain(`[${errorId}]`)
    expect(line).toContain("fetchItem")
    expect(logged).toBe(original)
  })

  it("lets errors thrown on purpose through without logging", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const forbidden = new AppError("FORBIDDEN", "Nein")

    const thrown = await run({
      next: () => Promise.reject(forbidden),
      serverFnMeta: meta,
    }).catch((e) => e)

    expect(thrown).toBe(forbidden)
    expect(log).not.toHaveBeenCalled()
  })
})
