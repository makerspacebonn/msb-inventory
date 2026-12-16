import { log } from "./log"

export const MINUTE = 60 * 1000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/**
 * Runs a task now and then every `every` milliseconds. The task returns how
 * many things it handled; `done` names them in the log ("Removed expired
 * sessions"). A failure is only logged: the next run catches up. Returns a
 * function that stops it
 */
export function scheduleEvery(
  every: number,
  done: string,
  task: (now: Date) => Promise<number>,
): () => void {
  const run = async () => {
    try {
      const count = await task(new Date())
      if (count > 0) log.info(done, { count })
    } catch (error) {
      log.error(`${done} failed`, { error })
    }
  }
  void run()
  const timer = setInterval(run, every)
  // Doesn't keep the process alive when the server stops
  timer.unref()
  return () => clearInterval(timer)
}
