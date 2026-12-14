/**
 * Writes docs/BacklogSummary.md: the open backlog items in one short list,
 * grouped by priority, each linked to its line in docs/Backlog.md.
 *   bun run backlog:summary            regenerate the summary
 *   bun run backlog:summary --check    exit 1 if the summary is missing or stale (for the gate)
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs"

const BACKLOG = "docs/Backlog.md"
const SUMMARY = "docs/BacklogSummary.md"
const PRIORITIES = ["High", "Medium", "Low"]

const items: { title: string; line: number; priority: string }[] = []
let heading: { title: string; line: number } | null = null
readFileSync(BACKLOG, "utf8")
  .split("\n")
  .forEach((text, index) => {
    const title = text.match(/^### (.+)$/)?.[1]
    if (title !== undefined) heading = { title: title.trim(), line: index + 1 }
    const priority = text.match(/^\*\*Priority:\*\*\s*(\w+)/)?.[1]
    if (priority !== undefined && heading) {
      // Finished items keep their entry, marked "✅ COMPLETED <date>"
      if (!heading.title.includes("✅")) items.push({ ...heading, priority })
      heading = null
    }
  })

const known = new Set(PRIORITIES)
const lines = [
  "# Backlog Summary",
  "",
  `Generated from [Backlog.md](./Backlog.md) with \`bun run backlog:summary\`; don't edit by hand.`,
  "",
  `**${items.length} open items**`,
]
for (const group of [...PRIORITIES, "Other"]) {
  const inGroup = items.filter((item) =>
    group === "Other" ? !known.has(item.priority) : item.priority === group,
  )
  if (inGroup.length === 0) continue
  lines.push("", `## ${group} (${inGroup.length})`, "")
  // Line links (#L<n>): the Orca rich Markdown editor follows only these into
  // another file. They stay right because the gate fails on a stale summary.
  lines.push(
    ...inGroup.map((item) => `- [${item.title}](./Backlog.md#L${item.line})`),
  )
}
const summary = `${lines.join("\n")}\n`

if (process.argv.includes("--check")) {
  if (existsSync(SUMMARY) && readFileSync(SUMMARY, "utf8") === summary) {
    console.log(`${SUMMARY}: up to date`)
    process.exit(0)
  }
  console.error(`${SUMMARY} is stale; run bun run backlog:summary`)
  process.exit(1)
}

const tmp = `${SUMMARY}.tmp`
writeFileSync(tmp, summary)
renameSync(tmp, SUMMARY)
console.log(`${SUMMARY}: ${items.length} open items`)
