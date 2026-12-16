import { describe, expect, it } from "vitest"
import { oneAtATime, processQueue } from "./oneAtATime"

describe("oneAtATime", () => {
  it("starts a call only after the one before has ended", async () => {
    const events: string[] = []
    let count = 0
    const task = oneAtATime(async () => {
      const run = ++count
      events.push(`start ${run}`)
      await new Promise((resolve) => setTimeout(resolve, 5))
      events.push(`end ${run}`)
      return run
    })
    expect(await Promise.all([task(), task()])).toEqual([1, 2])
    expect(events).toEqual(["start 1", "end 1", "start 2", "end 2"])
  })

  it("goes on after a failed run", async () => {
    let fail = true
    const task = oneAtATime(async () => {
      if (fail) {
        fail = false
        throw new Error("down")
      }
      return "ok"
    })
    await expect(task()).rejects.toThrow("down")
    expect(await task()).toBe("ok")
  })

  it("makes two copies of a task with one process queue wait for each other", async () => {
    const events: string[] = []
    const copy = (name: string) =>
      oneAtATime(async () => {
        events.push(`start ${name}`)
        await new Promise((resolve) => setTimeout(resolve, 5))
        events.push(`end ${name}`)
      }, processQueue("oneAtATime.test"))
    await Promise.all([copy("a")(), copy("b")()])
    expect(events).toEqual(["start a", "end a", "start b", "end b"])
  })
})
