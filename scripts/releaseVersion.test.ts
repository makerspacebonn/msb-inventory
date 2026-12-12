import { describe, expect, it } from "vitest"
import {
  bumpFor,
  bumpForAll,
  nextVersion,
  parseVersion,
} from "./releaseVersion"

describe("bumpFor", () => {
  it.each([
    ["feat(auth): SEC-011 tie logins to identity", "minor"],
    ["feat: add search", "minor"],
    ["fix(items): correct sorting", "patch"],
    ["docs(backlog): add UX-042", "patch"],
    ["chore(release): 0.5.21", "patch"],
    ["no conventional header", "patch"],
    ["feat(api)!: drop old route", "major"],
    ["fix!: change config format", "major"],
    ["refactor(db): rename\n\nBREAKING CHANGE: column renamed", "major"],
    ["fix: x\n\nBREAKING-CHANGE: y", "major"],
    // Only the footer counts, not the words in a sentence
    ["fix: mention a BREAKING CHANGE: inline", "patch"],
  ])("%j → %s", (message, bump) => {
    expect(bumpFor(message)).toBe(bump)
  })
})

describe("bumpForAll", () => {
  it.each([
    [[], null],
    [["fix: a", "docs: b"], "patch"],
    [["fix: a", "feat: b", "chore: c"], "minor"],
    [["feat: a", "fix!: b"], "major"],
  ] as const)("%j → %s", (messages, bump) => {
    expect(bumpForAll(messages)).toBe(bump)
  })
})

describe("nextVersion", () => {
  it.each([
    ["0.5.21", "patch", "0.5.22"],
    ["0.5.21", "minor", "0.6.0"],
    // Below 1.0.0 a breaking change is a minor step
    ["0.5.21", "major", "0.6.0"],
    ["1.2.3", "patch", "1.2.4"],
    ["1.2.3", "minor", "1.3.0"],
    ["1.2.3", "major", "2.0.0"],
  ] as const)("%s + %s → %s", (current, bump, next) => {
    const version = parseVersion(current)
    expect(version).not.toBeNull()
    if (version) expect(nextVersion(version, bump)).toBe(next)
  })
})

describe("parseVersion", () => {
  it.each(["", "1.2", "v1.2.3", "1.2.3-rc.1", "a.b.c"])("refuses %j", (t) => {
    expect(parseVersion(t)).toBeNull()
  })
})
