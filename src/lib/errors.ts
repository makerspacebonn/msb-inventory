/**
 * Errors that server functions throw on purpose. Each has a code the client
 * can react to, a message meant for the user and an HTTP status.
 *
 * Rule of thumb: an expected outcome the UI shows as part of the flow
 * (e.g. "undo blocked by a newer change") is a result like
 * `{ success: false, error }`; a request that can't be served throws an
 * AppError. Any other error is a bug, and its message stays out of the UI
 * (see `errorMessage`).
 *
 * Kept free of framework imports, so server, client and tests can use it.
 * The serialization adapter in `src/start.ts` brings the class across the
 * server function boundary, which by default only keeps an error's message.
 */

const STATUS = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  // The thing is taken already, e.g. an item someone else borrowed
  CONFLICT: 409,
  INVALID_INPUT: 400,
  TOO_LARGE: 413,
  NOT_CONFIGURED: 503,
  PRINTER_OFFLINE: 503,
  RATE_LIMITED: 429,
  AI_RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503,
  AI_FAILED: 502,
  // A bug: the details stay in the server log (see publicError.ts)
  INTERNAL: 500,
} as const

export type ErrorCode = keyof typeof STATUS

/** The plain data form of an AppError, as sent to the client */
export type AppErrorData = {
  code: ErrorCode
  message: string
  statusCode: number
  /** Only for INTERNAL: the id the full error is logged under */
  errorId?: string
}

export class AppError extends Error {
  override name = "AppError"
  readonly statusCode: number

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly errorId?: string,
  ) {
    super(message)
    this.statusCode = STATUS[code]
  }

  toJSON(): AppErrorData {
    return {
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      ...(this.errorId ? { errorId: this.errorId } : {}),
    }
  }

  static fromJSON(data: AppErrorData): AppError {
    return new AppError(data.code, data.message, data.errorId)
  }
}

export function isAppError(
  error: unknown,
  code?: ErrorCode,
): error is AppError {
  return (
    error instanceof AppError && (code === undefined || error.code === code)
  )
}

/**
 * For a general INTERNAL error: tells the user it was recorded and gives
 * the id to pass on, so an admin can find it in the server log
 */
export function errorReport(error: unknown): string | null {
  if (!isAppError(error, "INTERNAL") || !error.errorId) return null
  return `Der Fehler wurde unter der ID ${error.errorId} protokolliert. Bitte gib diese ID an einen Admin weiter.`
}

/**
 * The text to show the user for a failed action: an AppError's own
 * message, otherwise the fallback, as other errors may carry technical
 * details (SQL, file paths) that are neither helpful nor meant to be public.
 * A general INTERNAL error gets the fallback too, as it names the action,
 * followed by the report with its error id.
 */
export function errorMessage(error: unknown, fallback: string): string {
  if (isAppError(error) && error.code !== "INTERNAL") return error.message
  const report = errorReport(error)
  if (!report) return fallback
  return `${/[.!?]$/.test(fallback) ? fallback : `${fallback}.`} ${report}`
}
