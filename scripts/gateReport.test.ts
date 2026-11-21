import { describe, expect, it } from "vitest"
import {
  biomeCounts,
  formatSummary,
  junitCounts,
  type StepResult,
  tscCounts,
  vitestCounts,
} from "./gateReport"

describe("biomeCounts", () => {
  it.each([
    [
      "Checked 201 files in 84ms. No fixes applied.",
      "201 files, 0 errors, 0 warnings",
    ],
    [
      "Checked 1 file in 3ms. No fixes applied.\nFound 2 errors.\nFound 1 warning.",
      "1 file, 2 errors, 1 warning",
    ],
    [
      "\u001b[1mChecked 5 files\u001b[0m in 9ms.",
      "5 files, 0 errors, 0 warnings",
    ],
    ["biome crashed", null],
  ])("reads %j", (output, expected) => {
    expect(biomeCounts(output)).toBe(expected)
  })
})

describe("tscCounts", () => {
  it.each([
    ["", 0, "0 errors"],
    [
      "src/a.ts(3,1): error TS2322\n\nFound 1 error in src/a.ts:3",
      2,
      "1 error",
    ],
    ["Found 7 errors in 3 files.", 2, "7 errors"],
    ["command not found", 127, null],
  ])("reads %j with exit %i", (output, exitCode, expected) => {
    expect(tscCounts(output, exitCode)).toBe(expected)
  })
})

describe("vitestCounts", () => {
  const report = (overrides: Record<string, number> = {}) =>
    JSON.stringify({
      numTotalTests: 196,
      numPassedTests: 194,
      numFailedTests: 1,
      numPendingTests: 1,
      numTodoTests: 0,
      ...overrides,
    })

  it("reads passed, failed and skipped tests", () => {
    expect(vitestCounts(report())).toBe(
      "194 passed, 1 failed, 1 skipped (196 total)",
    )
  })

  it.each([
    ["no report", null],
    ["not JSON", "{"],
    ["wrong shape", JSON.stringify({ tests: 3 })],
  ])("returns null for %s", (_, json) => {
    expect(vitestCounts(json)).toBeNull()
  })
})

describe("junitCounts", () => {
  it("reads the root testsuites element", () => {
    const xml =
      '<?xml version="1.0"?>\n<testsuites id="" name="" tests="151" failures="2" skipped="3" errors="1" time="29.5">\n<testsuite tests="9" failures="0" skipped="0" errors="0">'
    expect(junitCounts(xml)).toBe("145 passed, 3 failed, 3 skipped (151 total)")
  })

  it("does not depend on attribute order", () => {
    const xml = '<testsuites errors="0" skipped="0" failures="0" tests="4">'
    expect(junitCounts(xml)).toBe("4 passed, 0 failed, 0 skipped (4 total)")
  })

  it.each([
    ["no report", null],
    ["no root element", "<testsuite tests='1'>"],
    ["missing attribute", '<testsuites tests="4" failures="0">'],
  ])("returns null for %s", (_, xml) => {
    expect(junitCounts(xml)).toBeNull()
  })
})

describe("formatSummary", () => {
  const aStep = (overrides: Partial<StepResult> = {}): StepResult => ({
    name: "lint",
    status: "passed",
    counts: "201 files, 0 errors, 0 warnings",
    durationMs: 84,
    ...overrides,
  })
  const now = new Date("2026-11-13T00:30:00Z")

  it("reports a passed gate with every check", () => {
    const summary = formatSummary({
      steps: [
        aStep(),
        aStep({ name: "e2e", counts: "151 passed", durationMs: 125_000 }),
      ],
      now,
      revision: "b8b4197",
    })
    expect(summary).toContain("# Gate: PASSED")
    expect(summary).toContain("Run at 2026-11-13T00:30:00.000Z on b8b4197")
    expect(summary).toContain(
      "| lint | passed | 201 files, 0 errors, 0 warnings | 84 ms |",
    )
    expect(summary).toContain("| e2e | passed | 151 passed | 2 min 5 s |")
  })

  it("names the failed check and lists the rest as not run", () => {
    const summary = formatSummary({
      steps: [
        aStep({
          name: "typecheck",
          status: "failed",
          counts: "2 errors",
          durationMs: 4_000,
        }),
        aStep({
          name: "build",
          status: "not run",
          counts: null,
          durationMs: null,
        }),
      ],
      now,
      revision: "b8b4197 + uncommitted changes",
    })
    expect(summary).toContain("# Gate: FAILED at typecheck")
    expect(summary).toContain("| typecheck | failed | 2 errors | 4 s |")
    expect(summary).toContain("| build | not run | – | – |")
  })
})
