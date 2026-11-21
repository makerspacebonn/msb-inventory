import { isNotFound, isRedirect } from "@tanstack/react-router"
import { AppError } from "./errors"

/**
 * What a server function may send to the browser for a thrown value.
 * Errors thrown on purpose (AppError) and routing signals (redirect,
 * not-found) pass through; anything else is a bug whose details (SQL, its
 * parameters, file paths, stack) stay on the server, so it becomes a
 * general INTERNAL error with an id. The caller logs the original under it.
 */
export function toPublicError(
  error: unknown,
  errorId: string = newErrorId(),
): unknown {
  if (error instanceof AppError || isRedirect(error) || isNotFound(error)) {
    return error
  }
  return new AppError(
    "INTERNAL",
    "Ein unerwarteter Fehler ist aufgetreten.",
    errorId,
  )
}

// Crockford base32: no I, L, O or U, so an id read out loud or typed
// from a screenshot can't be mixed up
const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

/** A short random id like "K7Q2-M9XD" (40 bits) to find an error in the log */
export function newErrorId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  const chars = Array.from(bytes, (b) => ID_ALPHABET[b % 32])
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`
}
