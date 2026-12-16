/** Where the last run of a task is kept: per task, or shared via a key */
export type RunQueue = { last: Promise<unknown> }

/**
 * A task that never runs twice at the same time: a call while it runs
 * waits for that run to end, also when it failed. Calls sharing `queue`
 * wait for each other, also from another copy of the module
 */
export function oneAtATime<T>(
  task: () => Promise<T>,
  queue: RunQueue = { last: Promise.resolve() },
): () => Promise<T> {
  return () => {
    const next = queue.last.then(task, task)
    queue.last = next.catch(() => undefined)
    return next
  }
}

const shared = globalThis as { runQueues?: Map<string, RunQueue> }

/**
 * A queue for the whole process, under a name: the server entry and the
 * server functions may each load their own copy of a module, and the dev
 * server loads it anew after changes
 */
export function processQueue(name: string): RunQueue {
  if (!shared.runQueues) shared.runQueues = new Map()
  let queue = shared.runQueues.get(name)
  if (!queue) {
    queue = { last: Promise.resolve() }
    shared.runQueues.set(name, queue)
  }
  return queue
}
