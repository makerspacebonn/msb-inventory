import { log, runInRequest } from "./log"
import { newErrorId } from "./publicError"

/**
 * An address without what can identify a person or let someone in: no
 * query (searches, login codes), no account ids, nothing long and random
 */
export function logPath(url: string): string {
  return new URL(url).pathname
    .replace(/^\/users\/.+/, "/users/…")
    .split("/")
    .map((part) => (part.length >= 20 ? "…" : part))
    .join("/")
}

/**
 * Gives a request its id and logs how it ended, without who sent it. An
 * error nobody handled is logged and answered with the id
 */
export async function withRequestLog(
  request: Request,
  handle: () => Promise<Response>,
): Promise<Response> {
  const context = { id: newErrorId(), functions: [] as string[] }
  const start = performance.now()
  return runInRequest(context, async () => {
    const response = await handle().catch((error: unknown) => {
      // The visitor left (reload, closed tab, cancelled fetch): 499 Client
      // Closed Request. Nobody receives it, it only keeps the log honest
      if (request.signal.aborted && error === request.signal.reason) {
        return new Response(null, { status: 499 })
      }
      log.error("Request failed", { error })
      return new Response(`Internal Server Error (${context.id})`, {
        status: 500,
      })
    })
    const path = logPath(request.url)
    const level =
      response.status >= 500
        ? "warn"
        : response.status < 400 && path.startsWith("/img/")
          ? "debug"
          : "info"
    log[level](`${request.method} ${path} ${response.status}`, {
      ms: Math.round(performance.now() - start),
      functions: context.functions.join(",") || undefined,
    })
    return response
  })
}
