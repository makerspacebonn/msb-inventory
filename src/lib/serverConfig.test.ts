import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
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
      baseUrl: "https://zeug.example",
      savePath: "/data/",
      authUrl: null,
      kanidm: null,
      devLogin: false,
      mqtt: null,
      mail: null,
      linkCheckAllowedHosts: new Set(),
    })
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

// Settings are read through the typed modules only, so a new reader can't
// pick its own default or forget the trailing slash again
describe("process.env", () => {
  const READERS = [
    "src/server.ts", // hands it to the check at start
    "src/db.ts", // also loaded by scripts and tests
    "src/lib/serverConfig.ts",
    "src/lib/aiConfig.ts",
    "src/lib/log.ts",
  ]

  it("is read only by the settings modules", () => {
    const root = path.join(__dirname, "../..")
    const readers = ["src", "components"].flatMap((dir) =>
      fs
        .readdirSync(path.join(root, dir), {
          recursive: true,
          encoding: "utf8",
        })
        .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".test.ts"))
        .map((file) => `${dir}/${file}`)
        .filter((file) =>
          fs
            .readFileSync(path.join(root, file), "utf8")
            .includes("process.env"),
        ),
    )
    expect(readers.sort()).toEqual([...READERS].sort())
  })
})
