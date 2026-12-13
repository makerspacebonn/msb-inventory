import { describe, expect, it } from "vitest"
import { DEFAULT_PRODUCT_LOOKUP_URL } from "./productLookup"
import { parseServerConfig } from "./serverConfig"

// ARCH-015

/** Only what is required */
const anEnv = (overrides: Record<string, string | undefined> = {}) => ({
  BASE_URL: "https://zeug.example",
  SAVE_PATH: "/data/",
  ...overrides,
})

describe("parseServerConfig", () => {
  it("leaves out what isn't set up", () => {
    expect(parseServerConfig(anEnv())).toEqual({
      production: false,
      development: false,
      baseUrl: "https://zeug.example",
      savePath: "/data/",
      authUrl: null,
      kanidm: null,
      devLogin: false,
      mqtt: null,
      mail: null,
      linkCheckAllowedHosts: new Set(),
      productLookupUrl: DEFAULT_PRODUCT_LOOKUP_URL,
    })
  })

  it.each([
    ["development", true],
    ["test", false],
    ["production", false],
  ])("knows the dev server: NODE_ENV=%s → %s", (nodeEnv, development) => {
    expect(parseServerConfig(anEnv({ NODE_ENV: nodeEnv })).development).toBe(
      development,
    )
  })

  it("drops trailing slashes from the public address", () => {
    expect(
      parseServerConfig(anEnv({ BASE_URL: "https://zeug.example//" })).baseUrl,
    ).toBe("https://zeug.example")
  })

  it("reads complete optional settings", () => {
    const config = parseServerConfig(
      anEnv({
        KANIDM_URL: "https://idm.example",
        KANIDM_CLIENT_ID: "inventory",
        KANIDM_CLIENT_SECRET: "secret",
        MQTT_BROKER_URL: "mqtts://mqtt.example:8883",
        MQTT_USERNAME: "inventar",
        SMTP_URL: "smtps://mail.example:465",
        MAIL_FROM: "inventar@mail.example",
        LINK_CHECK_ALLOWED_HOSTS: "wiki",
      }),
    )
    expect(config.kanidm).toEqual({
      url: "https://idm.example",
      clientId: "inventory",
      clientSecret: "secret",
      adminGroup: "zeug-admin",
    })
    expect(config.mqtt).toEqual({
      url: "mqtts://mqtt.example:8883",
      username: "inventar",
      password: undefined,
    })
    expect(config.mail).toEqual({
      smtpUrl: "smtps://mail.example:465",
      from: "inventar@mail.example",
    })
    expect([...config.linkCheckAllowedHosts]).toEqual(["wiki"])
  })

  it("never allows dev login in production", () => {
    const env = anEnv({ DEV_LOGIN: "true" })
    expect(parseServerConfig(env).devLogin).toBe(true)
    expect(parseServerConfig({ ...env, NODE_ENV: "production" }).devLogin).toBe(
      false,
    )
  })

  it("refuses to run without a required setting", () => {
    expect(() => parseServerConfig(anEnv({ SAVE_PATH: " " }))).toThrow(
      "SAVE_PATH is missing",
    )
  })
})
