import { describe, expect, it } from "vitest"
import { checkSettings, settingsProblems } from "./settings"

// SEC-007

const SECRET = "s".repeat(32)

/** Only what is required, all valid */
const anEnv = (overrides: Record<string, string | undefined> = {}) => ({
  DATABASE_URL: "postgres://user:pw@db:5432/inventory",
  BETTER_AUTH_SECRET: SECRET,
  BETTER_AUTH_URL: "https://zeug.example",
  BASE_URL: "https://zeug.example",
  SAVE_PATH: "/data",
  ...overrides,
})

describe("settingsProblems", () => {
  it("accepts the required settings without any optional ones", () => {
    expect(settingsProblems(anEnv(), true)).toEqual([])
  })

  it("accepts complete optional settings", () => {
    const env = anEnv({
      KANIDM_URL: "https://idm.example",
      KANIDM_CLIENT_ID: "inventory",
      KANIDM_CLIENT_SECRET: "secret",
      MQTT_BROKER_URL: "mqtts://mqtt.example:8883",
      SMTP_URL: "smtps://inventar:pw@mail.example:465",
      MAIL_FROM: "Inventar <inventar@mail.example>",
      DEV_LOGIN: "false",
      PORT: "3000",
      LOG_LEVEL: "warn",
      AI_MODELS: "gemini/gemini-3.8-flash",
      GEMINI_API_KEY: "key",
      LINK_CHECK_ALLOWED_HOSTS: "wiki, docs.intern:8080",
    })
    expect(settingsProblems(env, true)).toEqual([])
  })

  it.each([
    ["DATABASE_URL", undefined, "DATABASE_URL is missing"],
    ["DATABASE_URL", "mysql://db/x", "DATABASE_URL is not a postgres://"],
    ["BETTER_AUTH_SECRET", "short", "shorter than 32 characters"],
    ["BETTER_AUTH_URL", "zeug.example", "BETTER_AUTH_URL is not an http(s)"],
    ["BASE_URL", " ", "BASE_URL is missing"],
    ["SAVE_PATH", "", "SAVE_PATH is missing"],
    ["KANIDM_URL", "idm.example", "KANIDM_CLIENT_ID is missing"],
    ["MQTT_BROKER_URL", "http://mqtt", "MQTT_BROKER_URL is not an mqtt(s)"],
    ["SMTP_URL", "https://mail", "SMTP_URL is not an smtp(s)"],
    ["MAIL_FROM", "inventar", "MAIL_FROM is not an email address"],
    ["DEV_LOGIN", "yes", 'DEV_LOGIN must be "true" or "false"'],
    ["PORT", "80a", "PORT is not a port number"],
    ["LOG_LEVEL", "loud", "LOG_LEVEL"],
    [
      "LINK_CHECK_ALLOWED_HOSTS",
      "http://wiki/",
      "LINK_CHECK_ALLOWED_HOSTS must be host names",
    ],
    ["AI_MODELS", "ollama/llama", "OLLAMA_BASE_URL is missing"],
  ])("%s=%j: %s", (name, value, problem) => {
    const problems = settingsProblems(anEnv({ [name]: value }), true)
    expect(problems.join("\n")).toContain(problem)
  })

  it("lets a developer's machine do without better-auth's secret and address", () => {
    const env = anEnv({ BETTER_AUTH_SECRET: undefined, BETTER_AUTH_URL: "" })
    expect(settingsProblems(env, false)).toEqual([])
    expect(settingsProblems(env, true)).toEqual([
      "BETTER_AUTH_SECRET is missing",
      "BETTER_AUTH_URL is missing",
    ])
    // Set, they still have to be right
    expect(
      settingsProblems(anEnv({ BETTER_AUTH_SECRET: "short" }), false),
    ).toEqual(["BETTER_AUTH_SECRET is shorter than 32 characters"])
  })

  it("lists every missing part of the Kanidm login", () => {
    expect(
      settingsProblems(anEnv({ KANIDM_CLIENT_SECRET: "secret" }), true),
    ).toEqual([
      "KANIDM_URL is missing, needed with KANIDM_CLIENT_SECRET",
      "KANIDM_CLIENT_ID is missing, needed with KANIDM_CLIENT_SECRET",
    ])
  })
})

describe("checkSettings", () => {
  it("names every problem at once, and no value", () => {
    const env = { BETTER_AUTH_SECRET: "too-short-secret", BASE_URL: "x" }
    expect(() => checkSettings(env, true)).toThrow(
      /DATABASE_URL is missing[\s\S]*BETTER_AUTH_SECRET is shorter[\s\S]*BETTER_AUTH_URL is missing[\s\S]*BASE_URL is not[\s\S]*SAVE_PATH is missing/,
    )
    expect(() => checkSettings(env, true)).not.toThrow(/too-short-secret/)
  })

  it("passes with valid settings", () => {
    expect(() => checkSettings(anEnv(), true)).not.toThrow()
  })
})
