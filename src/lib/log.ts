/**
 * The server's log: one format with time, level and the id of the request,
 * e.g. `2026-12-09T10:00:00.000Z ERROR K7Q2-M9XD Saving failed`. The id is
 * also the error id users are shown, so searching for it finds everything
 * that belongs to the request (docs/Logs.md).
 *
 * Values of queries, email addresses and secrets are removed here, so no
 * caller has to think of it. Names and other texts can't be recognised:
 * don't pass them.
 *
 * Everything goes to stdout, so `docker logs … | grep` sees errors too.
 * Also used outside the bundle (server.ts, scripts/), so without `@/` imports.
 */
import { AsyncLocalStorage } from "node:async_hooks"

const LEVELS = ["debug", "info", "warn", "error"] as const
export type LogLevel = (typeof LEVELS)[number]

/** `error` is written with its stack and causes, on lines of its own */
export type LogFields = {
  error?: unknown
  [name: string]: unknown
}

export type Log = Record<
  LogLevel,
  (message: string, fields?: LogFields) => void
>

export type RequestContext = {
  id: string
  /** Names of the server functions called so far */
  functions: string[]
}

// Shared between server.ts and the bundle in dist, which each load this file
const shared = globalThis as { msbRequests?: AsyncLocalStorage<RequestContext> }
shared.msbRequests ??= new AsyncLocalStorage()
const requests = shared.msbRequests

/** Everything logged in `run`, also after an await, gets the request's id */
export function runInRequest<T>(context: RequestContext, run: () => T): T {
  return requests.run(context, run)
}

export function currentRequest(): RequestContext | undefined {
  return requests.getStore()
}

export function parseLogLevel(value: string | undefined): LogLevel {
  const name = value?.trim().toLowerCase() || "info"
  const level = LEVELS.find((l) => l === name)
  if (!level) {
    throw new Error(`LOG_LEVEL is "${value}", not one of ${LEVELS.join(", ")}`)
  }
  return level
}

export function createLog({
  env,
  now = () => new Date(),
  write = (text) => void process.stdout.write(text),
}: {
  env: Record<string, string | undefined>
  now?: () => Date
  write?: (text: string) => void
}): Log {
  const lowest = LEVELS.indexOf(parseLogLevel(env.LOG_LEVEL))
  const redact = redactor(env)

  const logAt =
    (level: LogLevel) =>
    (message: string, { error, ...fields }: LogFields = {}) => {
      if (LEVELS.indexOf(level) < lowest) return
      const text = [
        [message, ...formatFields(fields)].join(" "),
        ...(error === undefined ? [] : describeError(error)),
      ].join("\n")
      // Every line gets the start, so a search for the id finds whole errors
      // and text from outside can't pass for an entry of its own
      const start = `${now().toISOString()} ${level.toUpperCase().padEnd(5)} ${currentRequest()?.id ?? "-"} `
      const lines = redact(text)
        .split(/[\r\n\u2028\u2029]+/)
        .map((line) => start + line.replace(/\p{Cc}/gu, " "))
      write(`${lines.join("\n")}\n`)
    }

  return {
    debug: logAt("debug"),
    info: logAt("info"),
    warn: logAt("warn"),
    error: logAt("error"),
  }
}

function formatFields(fields: Record<string, unknown>): string[] {
  return Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => {
      const text = String(value)
      return `${name}=${/^[^\s"=]+$/.test(text) ? text : JSON.stringify(text)}`
    })
}

/** What Postgres and Node add to errors and is safe: no `detail`, no `where` */
const SAFE_DETAILS = ["code", "table", "column", "constraint", "syscall"]

function describeError(error: unknown, depth = 0): string[] {
  if (!(error instanceof Error)) {
    return [`  ${typeof error === "string" ? error : typeName(error)}`]
  }
  const details = Object.fromEntries(
    SAFE_DETAILS.map((name) => [name, Reflect.get(error, name)])
      // Bun adds a number as `column`: the position in the source
      .filter(([, value]) => typeof value === "string"),
  )
  // The stack repeats the message, with the values
  const stack = (error.stack ?? "")
    .replace(error.message, "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
  const causes = [
    error.cause,
    ...(error instanceof AggregateError ? error.errors : []),
  ].filter((cause) => cause !== undefined)
  return [
    [
      `  ${depth > 0 ? "caused by " : ""}${typeName(error)}: ${safeMessage(error).replace(/\s+/g, " ")}`,
      ...formatFields(details),
    ].join(" "),
    ...stack,
    ...(depth < 5 ? causes.flatMap((c) => describeError(c, depth + 1)) : []),
  ]
}

function safeMessage(error: Error): string {
  // Drizzle: "Failed query: <sql>\nparams: <values>"
  if ("params" in error && "query" in error) {
    return `Failed query: ${error.query}`
  }
  // Postgres' data errors quote the value: `… for type integer: "abc"`
  if (String(Reflect.get(error, "code")).startsWith("22")) {
    return error.message.replace(/".*"/s, '"…"')
  }
  return error.message
}

function typeName(value: unknown): string {
  if (typeof value !== "object" || value === null) return String(value)
  const own = value instanceof Error ? value.name : "Error"
  return own !== "Error" ? own : (value.constructor?.name ?? "Object")
}

function redactor(
  env: Record<string, string | undefined>,
): (text: string) => string {
  const secrets = Object.entries(env)
    .filter(([name]) => /(SECRET|PASSWORD|KEY|TOKEN)$/.test(name))
    .flatMap(([, value]) => (value && value.length >= 8 ? [value] : []))
  return (text) =>
    secrets
      .reduce((rest, secret) => rest.replaceAll(secret, "<secret>"), text)
      .replace(/:\/\/[^\s/@]+@/g, "://<login>@")
      .replace(/\bBearer\s+[^\s"]+/gi, "Bearer <token>")
      .replace(/[\w.%+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/gi, "<email>")
}

/**
 * Brings what libraries print into the log. Of objects only the type is
 * kept, as they can contain anything
 */
export function captureConsole(
  target: Log,
  console: Pick<Console, LogLevel | "log"> = globalThis.console,
): void {
  const capture =
    (level: LogLevel) =>
    (...args: unknown[]) => {
      const error = args.find((arg) => arg instanceof Error)
      const message = args
        .filter((arg) => !(arg instanceof Error))
        .map((arg) =>
          typeof arg === "object" && arg !== null
            ? `(${typeName(arg)})`
            : String(arg),
        )
        .join(" ")
      target[level](message || "Unexpected error", { error })
    }
  console.log = capture("info")
  for (const level of LEVELS) console[level] = capture(level)
}

export const log = createLog({ env: process.env })
