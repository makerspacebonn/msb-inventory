/**
 * Runs the whole quality gate in order and stops at the first failure:
 * lint/format, type check, unit tests, build, e2e. Writes a summary with the
 * result and counts of each check to logs/gate.md, followed by notes on
 * vulnerabilities and updates, which never fail the gate.
 *   bun run gate
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { collectNotes, formatNotes } from "./gateNotes"
import {
  biomeCounts,
  formatSummary,
  junitCounts,
  type StepResult,
  tscCounts,
  vitestCounts,
} from "./gateReport"

const SUMMARY = "logs/gate.md"
const VITEST_JSON = "logs/vitest.json"
const JUNIT_XML = "e2e/test-results/junit.xml"

interface Step {
  name: string
  cmd: string[]
  /** Files the step writes its counts to; removed before the run so stale results are never read */
  outputs?: string[]
  counts: (output: string, exitCode: number) => string | null
}

const readIfExists = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8") : null

const STEPS: Step[] = [
  { name: "lint", cmd: ["bunx", "biome", "check", "."], counts: biomeCounts },
  {
    name: "backlog summary",
    cmd: ["bun", "run", "backlog:summary", "--check"],
    counts: () => null,
  },
  { name: "typecheck", cmd: ["bun", "run", "typecheck"], counts: tscCounts },
  {
    name: "unit tests",
    cmd: [
      "bun",
      "run",
      "test",
      "--reporter=default",
      "--reporter=json",
      `--outputFile.json=${VITEST_JSON}`,
    ],
    outputs: [VITEST_JSON],
    counts: () => vitestCounts(readIfExists(VITEST_JSON)),
  },
  { name: "build", cmd: ["bun", "run", "build"], counts: () => null },
  {
    name: "e2e",
    cmd: ["bun", "run", "test:e2e"],
    outputs: [JUNIT_XML],
    counts: () => junitCounts(readIfExists(JUNIT_XML)),
  },
]

/** Copies a child's output to our own while keeping it for parsing. */
async function tee(
  stream: ReadableStream<Uint8Array>,
  sink: NodeJS.WriteStream,
) {
  const decoder = new TextDecoder()
  let text = ""
  for await (const chunk of stream) {
    sink.write(chunk)
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

async function run(step: Step): Promise<StepResult> {
  for (const file of step.outputs ?? []) rmSync(file, { force: true })
  console.log(`\n== ${step.name}: ${step.cmd.join(" ")}`)
  const started = performance.now()
  const child = Bun.spawn(step.cmd, {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, FORCE_COLOR: "1" },
  })
  const [out, err, exitCode] = await Promise.all([
    tee(child.stdout, process.stdout),
    tee(child.stderr, process.stderr),
    child.exited,
  ])
  return {
    name: step.name,
    status: exitCode === 0 ? "passed" : "failed",
    counts: step.counts(out + err, exitCode),
    durationMs: Math.round(performance.now() - started),
  }
}

function revision(): string {
  const git = (...args: string[]) =>
    Bun.spawnSync(["git", ...args])
      .stdout.toString()
      .trim()
  const sha = git("rev-parse", "--short", "HEAD") || "unknown revision"
  return git("status", "--porcelain") ? `${sha} + uncommitted changes` : sha
}

// Next to the checks, so they cost no extra time
const notes = collectNotes()
const results: StepResult[] = []
for (const step of STEPS) {
  const previousFailed = results.some((r) => r.status !== "passed")
  results.push(
    previousFailed
      ? { name: step.name, status: "not run", counts: null, durationMs: null }
      : await run(step),
  )
}

const now = new Date()
const summary = [
  formatSummary({ steps: results, now, revision: revision() }),
  formatNotes(await notes, now),
].join("\n")
mkdirSync("logs", { recursive: true })
writeFileSync(SUMMARY, summary)
console.log(`\n${summary}\nSummary written to ${SUMMARY}`)
process.exit(results.every((r) => r.status === "passed") ? 0 : 1)
