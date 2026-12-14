import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import z from "zod/v4"
import { defined } from "@/src/test/defined"
import {
  askAboutImages,
  buildRequest,
  rejectionDetails,
  rejectionError,
  unreachableDetails,
} from "./aiClient"
import type { AiModel } from "./aiConfig"
import { log } from "./log"

const answer = z.object({ name: z.string() })

const aModel = (name: string): AiModel => ({
  label: `test/${name}`,
  model: name,
  baseUrl: `http://${name}.test/v1`,
  apiKey: `key-${name}`,
})

const completion = (content: string) =>
  Response.json({ choices: [{ message: { role: "assistant", content } }] })

type Reply = () => Response | Promise<Response>

/** Asks models that reply as given, in their order */
function ask(replies: Record<string, Reply>, timeoutMs = 55_000) {
  const requests: { url: string; init: RequestInit }[] = []
  const result = askAboutImages({
    config: { models: Object.keys(replies).map(aModel), timeoutMs },
    prompt: "What is it?",
    images: ["data:image/png;base64,AAA", "data:image/jpeg;base64,BBB"],
    answer,
    fetch: async (url, init) => {
      requests.push({ url, init })
      const model = defined(new URL(url).hostname.split(".")[0], "host")
      return defined(replies[model], `reply of ${model}`)()
    },
  })
  return { result, requests }
}

const good: Reply = () => completion('{"name":"Drill"}')

beforeEach(() => {
  vi.spyOn(log, "warn").mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe("askAboutImages", () => {
  it("sends prompt, all images and the schema", async () => {
    const { result, requests } = ask({ first: good })
    expect(await result).toEqual({ name: "Drill" })

    const { url, init } = defined(requests[0], "request")
    expect(url).toBe("http://first.test/v1/chat/completions")
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer key-first",
    )
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: "first",
      messages: [
        {
          content: [
            { type: "text", text: "What is it?" },
            { image_url: { url: "data:image/png;base64,AAA" } },
            { image_url: { url: "data:image/jpeg;base64,BBB" } },
          ],
        },
      ],
      response_format: {
        json_schema: { schema: { required: ["name"] } },
      },
    })
  })

  it("asks only the first model when it answers", async () => {
    const { result, requests } = ask({ first: good, second: good })
    await result
    expect(requests).toHaveLength(1)
  })

  it.each<[string, Reply]>([
    ["is offline", () => Promise.reject(new TypeError("refused"))],
    ["has an error", () => new Response("oops", { status: 500 })],
    ["is rate limited", () => new Response("", { status: 429 })],
    ["rejects the request", () => new Response("", { status: 400 })],
    ["answers with a web page", () => new Response("<html>")],
    ["answers without JSON", () => completion("It's a drill!")],
    ["answers with other fields", () => completion('{"title":"Drill"}')],
  ])("asks the next model when one %s", async (_, reply) => {
    const { result, requests } = ask({ first: reply, second: good })
    expect(await result).toEqual({ name: "Drill" })
    expect(requests).toHaveLength(2)
    expect(log.warn).toHaveBeenCalledWith("AI model failed", {
      model: "test/first",
      reason: expect.any(String),
    })
  })

  it("stops waiting for a slow model, so the next one can answer", async () => {
    const { result } = askSlowFirst(100)
    expect(await result).toEqual({ name: "Drill" })
    expect(log.warn).toHaveBeenCalledWith("AI model failed", {
      model: "test/slow",
      reason: expect.stringContaining("no answer within"),
    })
  })

  it("keeps 20 seconds for each later model", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout")
    const down: Reply = () => new Response("", { status: 503 })
    await ask({ first: down, second: good }).result
    const [first, second] = timeout.mock.calls.map(([ms]) => ms / 1000)
    expect(first).toBeCloseTo(35, 0)
    expect(second).toBeCloseTo(55, 0)
  })

  it.each([
    [429, "Quota exceeded: GenerateRequestsPerDay", "AI_RATE_LIMITED", "Tages"],
    [429, "Please retry in 12.3s.", "AI_RATE_LIMITED", "in 13 Sekunden"],
    [402, "", "AI_UNAVAILABLE", "Guthaben"],
    [401, "", "NOT_CONFIGURED", "abgelehnt"],
    // Gemini's and OpenWebUI's real answers (2026-12-08)
    [400, "Please pass a valid API key", "NOT_CONFIGURED", "abgelehnt"],
    [400, '{"detail":"Model not found"}', "NOT_CONFIGURED", "gibt es nicht"],
    [404, "models/x is not found", "NOT_CONFIGURED", "gibt es nicht"],
    [413, "", "TOO_LARGE", "zu groß"],
    [503, "", "AI_UNAVAILABLE", "vorübergehend"],
    [400, "unsupported image", "AI_FAILED", "nicht verarbeiten"],
  ])("explains HTTP %i %s", async (status, body, code, message) => {
    await expect(
      ask({ only: () => new Response(body, { status }) }).result,
    ).rejects.toMatchObject({ code, message: expect.stringContaining(message) })
  })

  it("reports the last model's error when all fail", async () => {
    await expect(
      ask({
        first: () => new Response("", { status: 503 }),
        second: () => new Response("", { status: 402 }),
      }).result,
    ).rejects.toThrow("Guthaben")
  })

  it("says so when no model is configured", async () => {
    await expect(ask({}).result).rejects.toMatchObject({
      code: "NOT_CONFIGURED",
    })
  })

  it("logs neither keys nor answers", async () => {
    await ask({ first: () => completion('{"title":"Private"}') }).result.catch(
      () => {},
    )
    const logged = JSON.stringify(vi.mocked(log.warn).mock.calls)
    expect(logged).toContain("name")
    expect(logged).not.toMatch(/key-first|Private/)
  })
})

/** The first model never answers; only the abort signal ends its request */
function askSlowFirst(timeoutMs: number) {
  const result = askAboutImages({
    config: { models: [aModel("slow"), aModel("fast")], timeoutMs },
    prompt: "What is it?",
    images: [],
    answer,
    fetch: (url, init) =>
      url.includes("fast")
        ? Promise.resolve(completion('{"name":"Drill"}'))
        : new Promise((_, reject) => {
            init.signal?.addEventListener("abort", () =>
              reject(init.signal?.reason),
            )
          }),
  })
  return { result }
}

describe("buildRequest", () => {
  const request = (model: AiModel) =>
    buildRequest(model, {
      prompt: "What?",
      images: ["data:a", "data:b"],
      answer,
    })

  it("posts the prompt, the images and the answer schema", () => {
    const { url, headers, body } = request(aModel("one"))
    expect(url).toBe("http://one.test/v1/chat/completions")
    expect(headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer key-one",
    })
    expect(JSON.parse(body)).toEqual({
      model: "one",
      stream: false,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "What?" },
            { type: "image_url", image_url: { url: "data:a" } },
            { type: "image_url", image_url: { url: "data:b" } },
          ],
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "answer",
          strict: true,
          schema: z.toJSONSchema(answer),
        },
      },
    })
  })

  it("sends no authorization without an API key", () => {
    const { headers } = request({ ...aModel("local"), apiKey: null })
    expect(headers).toEqual({ "Content-Type": "application/json" })
  })
})

describe("failure details for the log", () => {
  it("names the timeout in seconds", () => {
    const timeout = new DOMException("slow", "TimeoutError")
    expect(unreachableDetails(timeout, 12_400)).toBe("no answer within 12 s")
  })

  it.each<[unknown, string]>([
    [new TypeError("fetch failed"), "not reachable (fetch failed)"],
    ["boom", "not reachable (boom)"],
  ])("names why %s could not reach the model", (error, details) => {
    expect(unreachableDetails(error, 1000)).toBe(details)
  })

  it("puts the rejection on one line, cut after 300 characters", () => {
    const details = rejectionDetails(500, `bad\n\n  gateway ${"x".repeat(400)}`)
    expect(details.startsWith("HTTP 500 bad gateway x")).toBe(true)
    expect(details).toHaveLength("HTTP 500 ".length + 300)
  })
})

describe("rejectionError", () => {
  it.each<[number, string, string, RegExp]>([
    [429, "limit per day", "AI_RATE_LIMITED", /Tageslimit/],
    [429, "Please retry in 7.2s", "AI_RATE_LIMITED", /in 8 Sekunden/],
    [429, "", "AI_RATE_LIMITED", /warte einen Moment/],
    [402, "", "AI_UNAVAILABLE", /Guthaben/],
    [401, "", "NOT_CONFIGURED", /"m" wurde abgelehnt/],
    [400, "invalid api key", "NOT_CONFIGURED", /abgelehnt/],
    [404, "", "NOT_CONFIGURED", /"m" gibt es nicht/],
    [400, "model foo not found", "NOT_CONFIGURED", /gibt es nicht/],
    [413, "", "TOO_LARGE", /zu groß/],
    [503, "", "AI_UNAVAILABLE", /vorübergehend/],
    [400, "", "AI_FAILED", /anderen Bild/],
  ])("HTTP %i %j means %s", (status, body, code, message) => {
    const error = rejectionError(status, body, "m")
    expect(error.code).toBe(code)
    expect(error.message).toMatch(message)
  })
})
