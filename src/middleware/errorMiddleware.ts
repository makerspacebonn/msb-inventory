import { createMiddleware } from "@tanstack/react-start"
import { checkSession } from "@/src/lib/auth-client"
import { AppError, isAppError } from "@/src/lib/errors"
import { toPublicError } from "@/src/lib/publicError"

/**
 * Keeps the details of unexpected errors on the server. Registered first in
 * `src/start.ts`, so it wraps every server function and the other global
 * middleware: the original is logged under an error id, the browser gets a
 * general error with that id.
 *
 * In the browser, an action refused for lack of a login checks the session,
 * so the page notices that it has ended (UX-033).
 */
export const errorMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    try {
      return await next()
    } catch (error) {
      if (typeof window !== "undefined" && isAppError(error, "UNAUTHORIZED")) {
        checkSession()
      }
      throw error
    }
  })
  .server(async ({ next, serverFnMeta }) => {
    try {
      return await next()
    } catch (error) {
      const publicError = toPublicError(error)
      if (publicError instanceof AppError && publicError !== error) {
        console.error(
          `[${publicError.errorId}] Server function ${serverFnMeta?.name ?? "?"} (${serverFnMeta?.filename ?? "?"}) failed:`,
          error,
        )
      }
      throw publicError
    }
  })
