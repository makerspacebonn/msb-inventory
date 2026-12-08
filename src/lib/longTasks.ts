import { AppError } from "./errors"

/** How long a finished task's result can still be fetched */
const KEEP_FINISHED_MS = 60 * 60 * 1000

/** How long one check waits; well below the time limits named below */
const CHECK_WAIT_MS = 5000

export type TaskState<T> = { done: false } | { done: true; result: T }

type Task<T> = { key: string; run: Promise<T>; finishedAt: number | null }

/**
 * Work that can take longer than a request may: Bun's server and the proxy
 * close a connection on which nothing happens for a while, and the browser
 * would report a failure although the work goes on. So a request only starts
 * the task, and further ones ask for its result (`waitForTask`).
 *
 * Kept in memory: after a restart of the server, the task is unknown
 */
export class LongTasks<T> {
  private readonly tasks = new Map<string, Task<T>>()

  constructor(private readonly now: () => number = Date.now) {}

  /**
   * Starts a task and returns its id. While one with the same key is running,
   * its id is returned instead of starting another one
   */
  start(key: string, run: () => Promise<T>): string {
    for (const [id, task] of this.tasks) {
      if (task.finishedAt === null) {
        if (task.key === key) return id
      } else if (this.now() - task.finishedAt > KEEP_FINISHED_MS) {
        this.tasks.delete(id)
      }
    }
    const id = crypto.randomUUID()
    const task: Task<T> = { key, run: run(), finishedAt: null }
    const finish = () => {
      task.finishedAt = this.now()
    }
    // Also keeps a failure nobody asks for from being an unhandled rejection
    task.run.then(finish, finish)
    this.tasks.set(id, task)
    return id
  }

  /** Waits a moment for the result. Throws the task's error if it failed */
  async check(id: string, waitMs = CHECK_WAIT_MS): Promise<TaskState<T>> {
    const task = this.tasks.get(id)
    if (!task) {
      throw new AppError(
        "NOT_FOUND",
        "Der Server wurde inzwischen neu gestartet. Lade die Seite neu und prüfe, ob alles da ist.",
      )
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const waited = new Promise<TaskState<T>>((resolve) => {
      timer = setTimeout(() => resolve({ done: false }), waitMs)
    })
    try {
      return await Promise.race([
        task.run.then((result) => ({ done: true as const, result })),
        waited,
      ])
    } finally {
      clearTimeout(timer)
    }
  }
}
