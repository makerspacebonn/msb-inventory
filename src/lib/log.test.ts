import { DrizzleQueryError } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { captureConsole, createLog, parseLogLevel, runInRequest } from "./log"

const NOW = new Date("2026-12-09T10:00:00.000Z")

function aLog(env: Record<string, string> = {}) {
  const lines: string[] = []
  const log = createLog({
    env,
    now: () => NOW,
    write: (text) => lines.push(...text.trimEnd().split("\n")),
  })
  return { log, lines, text: () => lines.join("\n") }
}

/** As Postgres and Drizzle report a second account with the same address */
const duplicateEmail = () =>
  new DrizzleQueryError(
    'insert into "users" ("name", "email") values ($1, $2)',
    ["Erika Muster", "erika@example.org"],
    Object.assign(
      new Error('duplicate key value violates unique constraint "users_email"'),
      {
        code: "23505",
        detail: "Key (email)=(erika@example.org) already exists.",
        table: "users",
        constraint: "users_email",
      },
    ),
  )

describe("format", () => {
  it("starts with time, level and request", () => {
    const { log, lines } = aLog()
    log.info("Server started", { port: 80 })
    runInRequest({ id: "K7Q2-M9XD", functions: [] }, () =>
      log.warn("Printer offline", { printer: "Brother QL" }),
    )
    expect(lines).toEqual([
      "2026-12-09T10:00:00.000Z INFO  - Server started port=80",
      '2026-12-09T10:00:00.000Z WARN  K7Q2-M9XD Printer offline printer="Brother QL"',
    ])
  })

  it("keeps the request across awaits, apart from others", async () => {
    const { log, lines } = aLog()
    const request = (id: string, ms: number) =>
      runInRequest({ id, functions: [] }, async () => {
        await new Promise((resolve) => setTimeout(resolve, ms))
        log.info("done")
      })
    await Promise.all([request("SLOW", 10), request("FAST", 1)])
    expect(lines.map((line) => line.split(" ").at(-2))).toEqual([
      "FAST",
      "SLOW",
    ])
  })

  it("starts every line of an error the same way, so one search finds all", () => {
    const { log, lines } = aLog()
    runInRequest({ id: "K7Q2-M9XD", functions: [] }, () =>
      log.error("Saving failed", { error: new Error("disk full") }),
    )
    expect(lines.length).toBeGreaterThan(2)
    for (const line of lines) {
      expect(line).toMatch(/^2026-12-09T10:00:00.000Z ERROR K7Q2-M9XD /)
    }
    expect(lines[1]).toContain("Error: disk full")
    expect(lines[2]).toContain("log.test.ts")
  })

  it("puts a message of several lines on one, without Bun's source position", () => {
    const { log, lines } = aLog()
    const error = new Error('[\n  {\n    "code": "too_big"\n  }\n]')
    log.error("Failed", { error: Object.assign(error, { column: 32 }) })
    expect(lines[1]).toMatch(/Error: \[ \{ "code": "too_big" \} \]$/)
  })

  it("can't be given a forged line", () => {
    const { log, lines } = aLog()
    log.info("a\n2026-01-01T00:00:00.000Z ERROR - forged\u001b[2J", {
      b: "c\nd",
    })
    for (const line of lines) expect(line).toMatch(/^2026-12-09T10:00:00.000Z /)
    expect(lines.join("")).not.toContain("\u001b")
  })
})

describe("level", () => {
  it("leaves out what is below LOG_LEVEL, by default debug", () => {
    for (const [level, count] of [
      [undefined, 3],
      ["", 3],
      ["debug", 4],
      ["warn", 2],
      ["error", 1],
    ] as const) {
      const { log, lines } = aLog(
        level === undefined ? {} : { LOG_LEVEL: level },
      )
      log.debug("x")
      log.info("x")
      log.warn("x")
      log.error("x")
      expect(lines, String(level)).toHaveLength(count)
    }
  })

  it("refuses an unknown level", () => {
    expect(() => parseLogLevel("verbose")).toThrow(/LOG_LEVEL.*debug, info/)
  })
})

describe("personal data and secrets", () => {
  it("keeps the values of a failed query out, but says what failed", () => {
    const { log, text } = aLog()
    log.error("Saving failed", { error: duplicateEmail() })
    expect(text()).not.toMatch(/Erika|erika|example\.org/)
    expect(text()).toContain('insert into "users"')
    expect(text()).toContain("code=23505")
    expect(text()).toContain("constraint=users_email")
  })

  it.each([
    ["22P02", 'invalid input syntax for type integer: "Erika "E" Muster"'],
    ["22003", 'value "Erika" is out of range for type integer'],
  ])("keeps the value Postgres couldn't read out (%s)", (code, message) => {
    const { log, text } = aLog()
    log.error("Failed", { error: Object.assign(new Error(message), { code }) })
    expect(text()).not.toMatch(/Erika|Muster/)
    expect(text()).toContain("for type integer")
  })

  it("removes email addresses, logins in addresses and bearer tokens", () => {
    const { log, text } = aLog()
    log.info("User erika@example.org not found", {
      url: "postgres://admin:geheim@db:5432/x",
      header: "Bearer abc.def-ghi",
    })
    expect(text()).not.toMatch(/erika|geheim|abc\.def/)
    expect(text()).toContain("db:5432")
  })

  it("removes the values of the secret settings", () => {
    const { log, text } = aLog({
      GEMINI_API_KEY: "AIza-very-secret",
      MQTT_PASSWORD: "hunter2hunter2",
    })
    log.error("Rejected: key AIza-very-secret", {
      error: new Error("login hunter2hunter2 refused"),
    })
    expect(text()).not.toMatch(/AIza|hunter2/)
  })
})

describe("captureConsole", () => {
  it("brings what libraries print into the log, without objects' content", () => {
    const { log, lines, text } = aLog()
    const target = { ...console }
    captureConsole(log, target)
    target.error("Login failed", { email: "erika" }, duplicateEmail())
    target.log("ready", 3)
    expect(lines[0]).toBe(
      "2026-12-09T10:00:00.000Z ERROR - Login failed (Object)",
    )
    expect(lines.at(-1)).toBe("2026-12-09T10:00:00.000Z INFO  - ready 3")
    expect(text()).not.toMatch(/erika/i)
  })
})
