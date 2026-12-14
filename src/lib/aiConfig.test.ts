import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { parseAiConfig } from "./aiConfig"

const labels = (env: Record<string, string>) =>
  parseAiConfig(env).models.map((m) => m.label)

describe("parseAiConfig", () => {
  it("has no models without any setting", () => {
    expect(labels({})).toEqual([])
    expect(labels({ AI_MODELS: " ", GEMINI_API_KEY: "" })).toEqual([])
  })

  it("keeps working with only a Gemini key", () => {
    expect(labels({ GEMINI_API_KEY: "k" })).toEqual(["gemini/gemini-3.8-flash"])
    expect(labels({ GEMINI_API_KEY: "k", GEMINI_MODEL: "other" })).toEqual([
      "gemini/other",
    ])
  })

  it("reads several models in their order, each with its provider", () => {
    const { models } = parseAiConfig({
      AI_MODELS: "openwebui/org/gemma4:26b, gemini/flash",
      OPENWEBUI_BASE_URL: "http://ai.local:3000/api/",
      OPENWEBUI_API_KEY: "local",
      GEMINI_API_KEY: "cloud",
    })
    expect(models).toEqual([
      {
        label: "openwebui/org/gemma4:26b",
        model: "org/gemma4:26b",
        baseUrl: "http://ai.local:3000/api",
        apiKey: "local",
      },
      {
        label: "gemini/flash",
        model: "flash",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
        apiKey: "cloud",
      },
    ])
  })

  it("needs no key for an own server", () => {
    const { models } = parseAiConfig({
      AI_MODELS: "ollama/gemma4",
      OLLAMA_BASE_URL: "http://localhost:11434/v1",
    })
    expect(defined(models[0], "model").apiKey).toBeNull()
  })

  it("lists every problem at once, without any key", () => {
    const parse = () =>
      parseAiConfig({
        AI_MODELS: "gemma4,openai/gpt,ollama/a,ollama/b,webui/c",
        WEBUI_BASE_URL: "ai.local",
        WEBUI_API_KEY: "secret",
        AI_TIMEOUT_SECONDS: "soon",
      })
    expect(parse).toThrow('"gemma4" is not in the form provider/model')
    expect(parse).toThrow("OPENAI_API_KEY is missing")
    expect(parse).toThrow("OLLAMA_BASE_URL is missing")
    expect(parse).toThrow("WEBUI_BASE_URL is not an http(s) address")
    expect(parse).toThrow("AI_TIMEOUT_SECONDS")
    expect(parse).not.toThrow("secret")
  })
})
