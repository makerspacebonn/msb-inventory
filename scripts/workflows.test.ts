import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"

// SEC-003: the automated builds only run code that was reviewed, with only
// the permissions they need
const DIR = path.join(__dirname, "../.github/workflows")
const workflows = fs
  .readdirSync(DIR)
  .filter((file) => /\.ya?ml$/.test(file))
  .map((file) => ({
    file,
    source: fs.readFileSync(path.join(DIR, file), "utf8"),
  }))

describe("workflows", () => {
  it("finds the workflows", () => {
    expect(workflows.length).toBeGreaterThan(0)
  })

  it.each(workflows)("$file pins actions to a commit", ({ source }) => {
    // A version name can be moved to other code later, a commit can't. The
    // version behind it is for people and for Renovate. The repository's own
    // workflows ("./.github/workflows/…") are reviewed with it (OPS-008)
    const used = [...source.matchAll(/uses:\s*(.+)/g)].map((match) =>
      defined(match[1], "uses"),
    )
    expect(
      used.filter(
        (use) =>
          !/^[\w./-]+@[0-9a-f]{40} # v[\d.]+$/.test(use) &&
          !/^\.\/\.github\/workflows\/[\w-]+\.ya?ml$/.test(use),
      ),
    ).toEqual([])
  })

  it.each(workflows)("$file can only read by default", ({ source }) => {
    expect(source).toMatch(/^permissions:\n {2}contents: read\n(?! )/m)
  })

  it("gives credentials to no action", () => {
    for (const { source } of workflows) {
      const steps = source.split(/^ {6}- /m)
      expect(
        steps.filter(
          (step) => step.includes("uses:") && step.includes("secrets."),
        ),
      ).toEqual([])
    }
  })
})
