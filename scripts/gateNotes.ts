/**
 * What the gate mentions without failing on it: known vulnerabilities and
 * waiting updates. They come from outside, so they must not block a commit
 * that has nothing to do with them. What to do about them: docs/Updates.md.
 *
 * A source that doesn't answer gives null and is reported as not checked:
 * silence would read as "everything is fine".
 */
import { z } from "zod"
import { stripAnsi } from "./gateReport"

const REPO = "makerspacebonn/msb-inventory"
const TIMEOUT_MS = 10_000
const DAY_MS = 24 * 60 * 60 * 1000
/** The daily scan may start hours late, so one missed day is no news yet */
const SCAN_OVERDUE_DAYS = 3

export interface ImageScan {
  clean: boolean
  finishedAt: Date
  url: string
}

export interface GateNotes {
  /** The last run of audit.yml, which scans the published image */
  imageScan: ImageScan | null
  /** npm packages with a known vulnerability */
  vulnerablePackages: string[] | null
  /** Docker images Renovate knows a newer version of */
  outdatedImages: string[] | null
  outdatedPackages: number | null
}

const AuditJson = z.record(z.string(), z.array(z.unknown()))

/** `bun audit --json`: the findings per package, `{}` when there are none. */
export function vulnerablePackages(json: string): string[] {
  return Object.keys(AuditJson.parse(JSON.parse(json)))
}

/**
 * `bun outdated` prints a table, and nothing when all is current. It also
 * lists packages whose newer version is too young to install; there, "latest"
 * is the installed version.
 */
export function outdatedPackageCount(table: string): number {
  return stripAnsi(table)
    .split("\n")
    .filter((line) => line.startsWith("| ") && !line.startsWith("| Package"))
    .map((line) => line.split("|").map((cell) => cell.trim()))
    .filter(([, , current, , latest]) => latest?.split(" ")[0] !== current)
    .length
}

const RunsJson = z.object({
  workflow_runs: z.array(
    z.object({
      conclusion: z.string(),
      updated_at: z.coerce.date(),
      html_url: z.string(),
    }),
  ),
})

/** GitHub's list of finished audit runs, newest first. */
export function lastImageScan(json: unknown): ImageScan {
  const run = RunsJson.parse(json).workflow_runs[0]
  if (!run) throw new Error("audit.yml has never run")
  return {
    clean: run.conclusion === "success",
    finishedAt: run.updated_at,
    url: run.html_url,
  }
}

const IssuesJson = z.array(
  z.object({ title: z.string(), body: z.string().nullable() }),
)

/**
 * The images with an update in Renovate's "Dependency Dashboard". It lists
 * everything Renovate watches, also what has no pull request yet. Images are
 * the entries pinned to a sha256 digest, which all of ours are.
 */
export function outdatedImages(json: unknown): string[] {
  const dashboard = IssuesJson.parse(json).find(
    (issue) => issue.title === "Dependency Dashboard",
  )
  const images = (dashboard?.body ?? "")
    .split("\n")
    .map((line) => line.match(/^\s*- `(\S+) \S+@sha256:[0-9a-f]+`(.*)$/))
    .filter((match) => match !== null)
  if (images.length === 0) throw new Error("No images in Renovate's dashboard")
  const outdated = images
    .filter(([, , rest]) => rest?.includes("[Updates:"))
    .map(([, name]) => name ?? "")
  return [...new Set(outdated)].sort()
}

const formatDay = (date: Date) =>
  date.toLocaleDateString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })

const NOT_CHECKED = "konnte nicht geprüft werden"

function imageScanNote(scan: ImageScan | null, now: Date): string {
  if (!scan) return `Image-Prüfung: ${NOT_CHECKED}`
  const day = formatDay(scan.finishedAt)
  const result = scan.clean
    ? `Image-Prüfung vom ${day} sauber`
    : `Image-Prüfung vom ${day} ROT: ${scan.url}`
  const days = Math.floor((now.getTime() - scan.finishedAt.getTime()) / DAY_MS)
  return days >= SCAN_OVERDUE_DAYS
    ? `${result} (seit ${days} Tagen nicht gelaufen)`
    : result
}

function vulnerablePackagesNote(names: string[] | null): string {
  if (!names) return `npm-Pakete: ${NOT_CHECKED}`
  return names.length === 0
    ? "npm-Pakete sauber"
    : `Lücken in npm-Paketen: ${names.join(", ")}`
}

function outdatedImagesNote(names: string[] | null): string {
  if (!names) return NOT_CHECKED
  return names.length === 0 ? "aktuell" : `Updates für ${names.join(", ")}`
}

function outdatedPackagesNote(count: number | null): string {
  if (count === null) return NOT_CHECKED
  return count === 0 ? "aktuell" : `${count} veraltet`
}

/** Markdown for the end of the gate's summary. */
export function formatNotes(notes: GateNotes, now: Date): string {
  return [
    "Hinweise (ohne Einfluss auf das Ergebnis, siehe docs/Updates.md):",
    "",
    `- Sicherheit: ${imageScanNote(notes.imageScan, now)}`,
    `- Sicherheit: ${vulnerablePackagesNote(notes.vulnerablePackages)}`,
    `- Docker-Images: ${outdatedImagesNote(notes.outdatedImages)}`,
    `- Pakete: ${outdatedPackagesNote(notes.outdatedPackages)}`,
    "",
  ].join("\n")
}

async function github(path: string): Promise<unknown> {
  const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  return response.json()
}

/** `bun audit` exits with 1 for findings, so only its output counts. */
async function bunOutput(args: string[], okCodes: number[]): Promise<string> {
  const child = Bun.spawn(["bun", ...args], {
    stdout: "pipe",
    stderr: "ignore",
    timeout: TIMEOUT_MS,
  })
  const [output, code] = await Promise.all([
    new Response(child.stdout).text(),
    child.exited,
  ])
  if (!okCodes.includes(code)) throw new Error(`bun ${args[0]} exited ${code}`)
  return output
}

const orNull = <T>(source: Promise<T>): Promise<T | null> =>
  source.catch(() => null)

/** Asks all sources at once. Never throws. */
export async function collectNotes(): Promise<GateNotes> {
  const [imageScan, vulnerable, images, packages] = await Promise.all([
    orNull(
      github(
        "actions/workflows/audit.yml/runs?branch=main&status=completed&per_page=1",
      ).then(lastImageScan),
    ),
    orNull(bunOutput(["audit", "--json"], [0, 1]).then(vulnerablePackages)),
    orNull(
      github("issues?creator=renovate%5Bbot%5D&state=open&per_page=100").then(
        outdatedImages,
      ),
    ),
    orNull(bunOutput(["outdated"], [0]).then(outdatedPackageCount)),
  ])
  return {
    imageScan,
    vulnerablePackages: vulnerable,
    outdatedImages: images,
    outdatedPackages: packages,
  }
}
