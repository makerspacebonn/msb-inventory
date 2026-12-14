import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { AppError } from "./errors"
import { LongTasks } from "./longTasks"
import { waitForTask } from "./waitForTask"

/** A task that finishes when the test says so */
function aTask() {
  let finish: (value: string) => void = () => {}
  let fail: (error: Error) => void = () => {}
  const promise = new Promise<string>((resolve, reject) => {
    finish = resolve
    fail = reject
  })
  return { run: () => promise, finish, fail }
}

describe("LongTasks", () => {
  it("answers while the task is running, and has its result later", async () => {
    const tasks = new LongTasks<string>()
    const task = aTask()
    const id = tasks.start("backup", task.run)
    expect(await tasks.check(id, 1)).toEqual({ done: false })

    task.finish("backup.zip")
    const done = { done: true, result: "backup.zip" }
    expect(await tasks.check(id, 1000)).toEqual(done)
    // Asked again, e.g. because the first answer got lost
    expect(await tasks.check(id, 1000)).toEqual(done)
  })

  it("doesn't start a running task twice, but again afterwards", async () => {
    const tasks = new LongTasks<string>()
    const task = aTask()
    let runs = 0
    const run = () => {
      runs++
      return task.run()
    }
    const id = tasks.start("backup", run)
    expect(tasks.start("backup", run)).toBe(id)
    expect(tasks.start("other", run)).not.toBe(id)
    expect(runs).toBe(2)

    task.finish("backup.zip")
    await tasks.check(id, 1000)
    expect(tasks.start("backup", run)).not.toBe(id)
    expect(runs).toBe(3)
  })

  it("passes on why a task failed, and can start it again", async () => {
    const tasks = new LongTasks<string>()
    const task = aTask()
    const id = tasks.start("backup", task.run)
    task.fail(new Error("disk full"))
    await expect(tasks.check(id, 1000)).rejects.toThrow("disk full")
    expect(tasks.start("backup", async () => "ok")).not.toBe(id)
  })

  it("forgets results after an hour, and says so for unknown tasks", async () => {
    let now = 0
    const tasks = new LongTasks<string>(() => now)
    const id = tasks.start("first", async () => "ok")
    await tasks.check(id, 1000)

    now = 59 * 60 * 1000
    tasks.start("second", async () => "ok")
    expect(await tasks.check(id, 1000)).toEqual({ done: true, result: "ok" })

    now = 61 * 60 * 1000
    tasks.start("third", async () => "ok")
    await expect(tasks.check(id, 1000)).rejects.toThrow("neu gestartet")
  })
})

describe("waitForTask", () => {
  const running = { done: false } as const
  const answers = (...list: ({ done: false } | string | Error)[]) => {
    let asked = 0
    const check = async () => {
      const answer = defined(list[Math.min(asked++, list.length - 1)], "answer")
      if (answer instanceof Error) throw answer
      return typeof answer === "string"
        ? ({ done: true, result: answer } as const)
        : answer
    }
    return { check, asked: () => asked }
  }

  it("asks until the task has finished, also over lost connections", async () => {
    const lost = new TypeError("Failed to fetch")
    const { check, asked } = answers(running, lost, lost, running, "ok")
    expect(await waitForTask(check, 0)).toBe("ok")
    expect(asked()).toBe(5)
  })

  it("stops when the server says that the task failed", async () => {
    const { check, asked } = answers(
      running,
      new AppError("INTERNAL", "Kaputt"),
    )
    await expect(waitForTask(check, 0)).rejects.toThrow("Kaputt")
    expect(asked()).toBe(2)
  })

  it("gives up when the server stays away", async () => {
    const { check, asked } = answers(new TypeError("Failed to fetch"))
    await expect(waitForTask(check, 0)).rejects.toThrow("Failed to fetch")
    expect(asked()).toBe(10)
  })
})
