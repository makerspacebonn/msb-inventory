/**
 * SEC-007: checks every setting when the server starts, so a broken
 * deployment stops at once with a list of all problems instead of failing
 * later (empty links, a login that never works). The settings themselves are
 * described in `.env_example`. Messages name settings, never their values.
 */
import { aiConfigProblems } from "./aiConfig"
import { parseAllowedHosts } from "./linkCheck"
import { parseLogLevel } from "./log"

type Env = Record<string, string | undefined>

const hasProtocol = (value: string, protocols: readonly string[]) =>
  URL.canParse(value) && protocols.includes(new URL(value).protocol)

const HTTP = ["http:", "https:"]

const KANIDM = ["KANIDM_URL", "KANIDM_CLIENT_ID", "KANIDM_CLIENT_SECRET"]

/**
 * `production`: a built app. On a developer's machine better-auth makes do
 * without its secret and address (localhost:3000)
 */
export function settingsProblems(env: Env, production: boolean): string[] {
  const problems: string[] = []
  const read = (name: string) => env[name]?.trim() || null

  const required = (name: string, check?: [(v: string) => boolean, string]) => {
    const value = read(name)
    if (!value) problems.push(`${name} is missing`)
    else if (check && !check[0](value)) problems.push(`${name} ${check[1]}`)
  }
  const optional = (name: string, check: [(v: string) => boolean, string]) => {
    const value = read(name)
    if (value && !check[0](value)) problems.push(`${name} ${check[1]}`)
  }
  const httpUrl: [(v: string) => boolean, string] = [
    (v) => hasProtocol(v, HTTP),
    "is not an http(s) address",
  ]

  required("DATABASE_URL", [
    (v) => hasProtocol(v, ["postgres:", "postgresql:"]),
    "is not a postgres:// address",
  ])
  const secret: [(v: string) => boolean, string] = [
    (v) => v.length >= 32,
    "is shorter than 32 characters",
  ]
  if (production) {
    required("BETTER_AUTH_SECRET", secret)
    required("BETTER_AUTH_URL", httpUrl)
  } else {
    optional("BETTER_AUTH_SECRET", secret)
    optional("BETTER_AUTH_URL", httpUrl)
  }
  // Links on labels and in shared previews start with it
  required("BASE_URL", httpUrl)
  required("SAVE_PATH")

  // Kanidm is optional, but half of it is a login that can't work
  const kanidmSet = KANIDM.filter(read)
  if (kanidmSet.length > 0 && kanidmSet.length < KANIDM.length) {
    for (const name of KANIDM.filter((n) => !read(n))) {
      problems.push(`${name} is missing, needed with ${kanidmSet.join(", ")}`)
    }
  }
  optional("KANIDM_URL", httpUrl)

  optional("MQTT_BROKER_URL", [
    (v) => hasProtocol(v, ["mqtt:", "mqtts:", "ws:", "wss:"]),
    "is not an mqtt(s):// or ws(s):// address",
  ])
  // Reminder emails (LEND-007): both or neither
  optional("SMTP_URL", [
    (v) => hasProtocol(v, ["smtp:", "smtps:"]),
    "is not an smtp(s):// address",
  ])
  optional("MAIL_FROM", [(v) => v.includes("@"), "is not an email address"])
  if (read("SMTP_URL") && !read("MAIL_FROM")) {
    problems.push("MAIL_FROM is missing, needed with SMTP_URL")
  }
  optional("DEV_LOGIN", [
    (v) => v === "true" || v === "false",
    'must be "true" or "false"',
  ])
  optional("PORT", [
    (v) => /^\d+$/.test(v) && +v > 0 && +v < 65536,
    "is not a port number",
  ])
  try {
    parseLogLevel(read("LOG_LEVEL") ?? undefined)
  } catch (error) {
    problems.push(error instanceof Error ? error.message : "LOG_LEVEL")
  }
  optional("LINK_CHECK_ALLOWED_HOSTS", [
    (v) => parseAllowedHosts(v) !== null,
    'must be host names, like "wiki,docs:8080", separated by commas',
  ])
  problems.push(...aiConfigProblems(env))
  return problems
}

/** Throws one error that lists every problem */
export function checkSettings(env: Env, production: boolean): void {
  const problems = settingsProblems(env, production)
  if (problems.length > 0) {
    throw new Error(
      `The server can't start, settings to fix (see .env_example):\n${problems.map((p) => `- ${p}`).join("\n")}`,
    )
  }
}
