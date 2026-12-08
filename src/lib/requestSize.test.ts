import { afterEach, describe, expect, it, vi } from "vitest"
import { isAppError } from "./errors"
import { fetchWithinLimit, MAX_REQUEST_BYTES } from "./requestSize"

function answerWith(response: Response) {
  const network = vi.fn(async () => response)
  vi.stubGlobal("fetch", network)
  return network
}

const post = (body: string) =>
  fetchWithinLimit("/_serverFn/save", { method: "POST", body })

afterEach(() => vi.unstubAllGlobals())

describe("fetchWithinLimit", () => {
  it("passes on a request up to the limit and its response", async () => {
    const response = new Response("saved")
    const network = answerWith(response)
    expect(await post("x".repeat(MAX_REQUEST_BYTES))).toBe(response)
    expect(network).toHaveBeenCalledOnce()
  })

  it("doesn't send a request over the limit", async () => {
    const network = answerWith(new Response("saved"))
    const error = await post("x".repeat(MAX_REQUEST_BYTES + 1)).catch((e) => e)
    expect(isAppError(error, "TOO_LARGE")).toBe(true)
    expect(network).not.toHaveBeenCalled()
  })

  it("counts bytes, not characters", async () => {
    answerWith(new Response("saved"))
    await expect(
      post("ü".repeat(MAX_REQUEST_BYTES / 2 + 1)),
    ).rejects.toMatchObject({ code: "TOO_LARGE" })
  })

  it("explains a rejection by the proxy", async () => {
    answerWith(new Response("<h1>413</h1>", { status: 413 }))
    await expect(post("small")).rejects.toMatchObject({ code: "TOO_LARGE" })
  })

  it("leaves other failures to the caller", async () => {
    const response = new Response("down", { status: 502 })
    answerWith(response)
    expect(await post("small")).toBe(response)
  })
})
