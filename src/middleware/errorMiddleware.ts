import { createMiddleware } from "@tanstack/react-start"
import { AppError } from "@/src/lib/errors"
import { toPublicError } from "@/src/lib/publicError"

/**
 * Keeps the details of unexpected errors on the server. Registered first in
 * `src/start.ts`, so it wraps every server function and the other global
 * middleware: the original is logged under an error id, the browser gets a
 * general error with that id.
 */
export const errorMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => {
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
  },
)
