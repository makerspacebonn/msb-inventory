/**
 * Prints the next version from the commits since the last version tag
 * (OPS-002), e.g. `0.6.0 minor: breaking 0, features 1, other 2 (3 commits
 * since 0.5.21)`.
 * An argument (patch, minor, major) overrides the derived step. Exits 1 when
 * there is nothing to release or the input can't be read.
 *
 *   bun run release:version [patch|minor|major]
 */
import { execFileSync } from "node:child_process"
import {
  type Bump,
  bumpFor,
  bumpForAll,
  nextVersion,
  parseVersion,
} from "./releaseVersion"

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8" })
}

function fail(message: string): never {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const BUMPS: readonly string[] = ["patch", "minor", "major"]
const isBump = (text: string): text is Bump => BUMPS.includes(text)

const argument = process.argv[2]
if (argument !== undefined && !isBump(argument)) {
  fail(`Unknown step "${argument}": use patch, minor or major`)
}
const override = argument !== undefined && isBump(argument) ? argument : null

const lastTag = git(
  "tag",
  "--list",
  "[0-9]*.[0-9]*.[0-9]*",
  "--sort=-version:refname",
)
  .split("\n")
  .find((tag) => parseVersion(tag))
const current = parseVersion(lastTag ?? "0.0.0")
if (!current) fail("No version to start from")

const range = lastTag ? `${lastTag}..HEAD` : "HEAD"
const messages = git("log", range, "--format=%B%x00")
  .split("\0")
  .map((message) => message.trim())
  .filter(Boolean)

const derived = bumpForAll(messages)
if (!derived) fail(`No commits since ${lastTag}: nothing to release`)

const bump = override ?? derived
const counts = (kind: Bump) =>
  messages.filter((message) => bumpFor(message) === kind).length
const reason =
  `breaking ${counts("major")}, features ${counts("minor")}, ` +
  `other ${counts("patch")} (${messages.length} commits since ${lastTag ?? "the start"})`

process.stdout.write(
  `${nextVersion(current, bump)} ${bump}${override ? ` (derived: ${derived})` : ""}: ${reason}\n`,
)
