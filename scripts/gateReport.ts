/**
 * Pure helpers for scripts/gate.ts: read the counts out of each check's
 * output and write the summary. Kept free of I/O so they can be unit-tested.
 */
import { z } from "zod"

export type StepStatus = "passed" | "failed" | "not run"

export interface StepResult {
  name: string
  status: StepStatus
  /** e.g. "196 passed, 0 failed"; null when the check reports no counts */
  counts: string | null
  durationMs: number | null
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g")

export function stripAnsi(text: string): string {
  return text.replace(ANSI, "")
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`
}

function firstNumber(text: string, pattern: RegExp): number | null {
  const match = text.match(pattern)
  return match ? Number(match[1]) : null
}

/** `biome check` output: "Checked 201 files in 84ms." plus optional "Found 2 errors." */
export function biomeCounts(output: string): string | null {
  const text = stripAnsi(output)
  const files = firstNumber(text, /Checked (\d+) files?/)
  if (files === null) return null
  const errors = firstNumber(text, /Found (\d+) errors?/) ?? 0
  const warnings = firstNumber(text, /Found (\d+) warnings?/) ?? 0
  return `${plural(files, "file")}, ${plural(errors, "error")}, ${plural(warnings, "warning")}`
}

/** `tsc --noEmit` prints nothing on success and "Found 3 errors in …" on failure. */
export function tscCounts(output: string, exitCode: number): string | null {
  const errors = firstNumber(stripAnsi(output), /Found (\d+) errors?/)
  if (errors !== null) return plural(errors, "error")
  return exitCode === 0 ? "0 errors" : null
}

const VitestJson = z.object({
  numTotalTests: z.number(),
  numPassedTests: z.number(),
  numFailedTests: z.number(),
  numPendingTests: z.number(),
  numTodoTests: z.number(),
})

/** The file written by vitest's json reporter; null if missing or not the expected shape. */
export function vitestCounts(json: string | null): string | null {
  if (json === null) return null
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return null
  }
  const parsed = VitestJson.safeParse(raw)
  if (!parsed.success) return null
  const r = parsed.data
  const skipped = r.numPendingTests + r.numTodoTests
  return `${r.numPassedTests} passed, ${r.numFailedTests} failed, ${skipped} skipped (${r.numTotalTests} total)`
}

/** Playwright's junit.xml: the attributes of the root <testsuites> element. */
export function junitCounts(xml: string | null): string | null {
  if (xml === null) return null
  const attributes = xml.match(/<testsuites\b([^>]*)>/)?.[1]
  if (attributes === undefined) return null
  const attr = (name: string) =>
    firstNumber(attributes, new RegExp(`\\b${name}="(\\d+)"`))
  const tests = attr("tests")
  const failures = attr("failures")
  const errors = attr("errors")
  const skipped = attr("skipped")
  if (
    tests === null ||
    failures === null ||
    errors === null ||
    skipped === null
  ) {
    return null
  }
  const failed = failures + errors
  const passed = tests - failed - skipped
  return `${passed} passed, ${failed} failed, ${skipped} skipped (${tests} total)`
}

function formatDuration(ms: number | null): string {
  if (ms === null) return "–"
  if (ms < 1000) return `${ms} ms`
  const seconds = Math.round(ms / 1000)
  return seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

export interface SummaryInput {
  steps: StepResult[]
  now: Date
  /** e.g. "b8b4197" or "b8b4197 + uncommitted changes" */
  revision: string
}

/** Markdown summary of one gate run. */
export function formatSummary({ steps, now, revision }: SummaryInput): string {
  const passed = steps.every((s) => s.status === "passed")
  const failed = steps.find((s) => s.status === "failed")
  const verdict = passed
    ? "PASSED"
    : `FAILED at ${failed?.name ?? "an unknown step"}`
  const rows = steps.map(
    (s) =>
      `| ${s.name} | ${s.status} | ${s.counts ?? "–"} | ${formatDuration(s.durationMs)} |`,
  )
  return [
    `# Gate: ${verdict}`,
    "",
    `Run at ${now.toISOString()} on ${revision}`,
    "",
    "| Check | Result | Counts | Duration |",
    "|---|---|---|---|",
    ...rows,
    "",
  ].join("\n")
}
