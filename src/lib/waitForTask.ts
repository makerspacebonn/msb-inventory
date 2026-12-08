import { isAppError } from "./errors"
import type { TaskState } from "./longTasks"

const MAX_LOST_CHECKS = 10
const RETRY_AFTER_MS = 2000

/**
 * In the browser: asks for a long task's result until it has finished. A
 * check that gets no answer, e.g. because the phone was locked or lost its
 * connection, is repeated; an answer that the task failed is final
 */
export async function waitForTask<T>(
  check: () => Promise<TaskState<T>>,
  retryAfterMs = RETRY_AFTER_MS,
): Promise<T> {
  let lost = 0
  for (;;) {
    try {
      const state = await check()
      if (state.done) return state.result
      lost = 0
    } catch (error) {
      if (isAppError(error) || ++lost >= MAX_LOST_CHECKS) throw error
      await new Promise((resolve) => setTimeout(resolve, retryAfterMs))
    }
  }
}
