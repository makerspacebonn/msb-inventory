import { afterEach, describe, expect, it, vi } from "vitest"
import { AppError } from "@/src/lib/errors"
import { log, runInRequest } from "@/src/lib/log"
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
    const logged = vi.spyOn(log, "error").mockImplementation(() => {})
    const original = new Error("Failed query: select 1")
    const request = { id: "K7Q2-M9XD", functions: [] }

    const thrown = await runInRequest(request, () =>
      run({
        next: () => Promise.reject(original),
        serverFnMeta: meta,
      }).catch((e) => e),
    )

    expect(thrown).toBeInstanceOf(AppError)
    expect((thrown as AppError).errorId).toBe("K7Q2-M9XD")
    expect(logged).toHaveBeenCalledExactlyOnceWith("fetchItem failed", {
      errorId: "K7Q2-M9XD",
      error: original,
    })
    expect(request.functions).toEqual(["fetchItem"])
  })

  it("lets errors thrown on purpose through and logs only their code", async () => {
    const info = vi.spyOn(log, "info").mockImplementation(() => {})
    const error = vi.spyOn(log, "error").mockImplementation(() => {})
    const forbidden = new AppError("FORBIDDEN", "Nein, Erika")

    const thrown = await run({
      next: () => Promise.reject(forbidden),
      serverFnMeta: meta,
    }).catch((e) => e)

    expect(thrown).toBe(forbidden)
    expect(error).not.toHaveBeenCalled()
    expect(info).toHaveBeenCalledExactlyOnceWith("fetchItem refused", {
      code: "FORBIDDEN",
    })
  })
})
