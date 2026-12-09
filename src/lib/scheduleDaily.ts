import { log } from "./log"

const DAY = 24 * 60 * 60 * 1000

/**
 * Runs a clean-up now and then once a day. `what` names the things it
 * removes; it returns how many. A failure is only logged: the next run
 * catches up. Returns a function that stops it
 */
export function scheduleDaily(
  what: string,
  removeExpired: (now: Date) => Promise<number>,
): () => void {
  const run = async () => {
    try {
      const count = await removeExpired(new Date())
      if (count > 0) log.info(`Removed ${what}`, { count })
    } catch (error) {
      log.error(`Removing ${what} failed`, { error })
    }
  }
  void run()
  const timer = setInterval(run, DAY)
  // Doesn't keep the process alive when the server stops
  timer.unref()
  return () => clearInterval(timer)
}
