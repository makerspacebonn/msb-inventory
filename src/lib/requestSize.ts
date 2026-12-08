import { AppError } from "./errors"

/**
 * Largest request the production proxy accepts (`client_max_body_size 10m`,
 * see docs/runtime-traps.md)
 */
export const MAX_REQUEST_BYTES = 10 * 1024 * 1024

const tooLarge = () =>
  new AppError(
    "TOO_LARGE",
    "Das ist zu groß zum Speichern oder Hochladen. Entferne ein Bild oder nimm ein kleineres, oder kürze lange Texte. Versuche es dann noch einmal.",
  )

/**
 * The browser's `fetch` for all server functions (`src/start.ts`): a request
 * that is too large fails with a message for the user. Checked before
 * sending, as phones may only report a lost connection when the proxy stops
 * an upload; its 413 is still handled, in case its limit is lower
 */
export async function fetchWithinLimit(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (
    typeof init?.body === "string" &&
    new Blob([init.body]).size > MAX_REQUEST_BYTES
  ) {
    throw tooLarge()
  }
  const response = await fetch(input, init)
  if (response.status === 413) throw tooLarge()
  return response
}
