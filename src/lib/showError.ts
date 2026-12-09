import { toast } from "sonner"
import { errorMessage } from "./errors"

/**
 * Shows a failed action as a toast. When the login has ended, the
 * LoginEndedDialog offers logging in again (see errorMiddleware)
 */
export function showError(error: unknown, fallback: string) {
  // biome-ignore lint/suspicious/noConsole: runs in the browser
  console.error(error)
  toast.error(errorMessage(error, fallback))
}
