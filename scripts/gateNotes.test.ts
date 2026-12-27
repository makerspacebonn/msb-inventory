import { describe, expect, it } from "vitest"
import {
  formatNotes,
  type GateNotes,
  lastImageScan,
  outdatedImages,
  outdatedPackageCount,
  vulnerablePackages,
} from "./gateNotes"

describe("vulnerablePackages", () => {
  it("names each package with a finding once", () => {
    const json = JSON.stringify({
      lodash: [{ severity: "high" }, { severity: "moderate" }],
      hono: [{ severity: "low" }],
    })
    expect(vulnerablePackages(json)).toEqual(["lodash", "hono"])
  })

  it("is empty for a clean report", () => {
    expect(vulnerablePackages("{}\n")).toEqual([])
  })

  it.each(["", "error: no lockfile"])("refuses %j as a report", (output) => {
    expect(() => vulnerablePackages(output)).toThrow()
  })
})

describe("outdatedPackageCount", () => {
  it("counts packages, but not those whose update is too young", () => {
    const table = `bun outdated v1.4.4 (38afee6c8)
|-----------------------------------------------|
| Package          | Current | Update  | Latest   |
|------------------|---------|---------|----------|
| ansis            | 4.5.0   | 4.6.1   | 4.6.1    |
|------------------|---------|---------|----------|
| eta              | 4.6.1   | 4.6.1 * | 4.6.1 *  |
|------------------|---------|---------|----------|
| nodemailer       | 10.6.6  | 10.6.6  | 11.1.0 * |
|------------------|---------|---------|----------|
| \u001b[1mvite\u001b[0m (dev)       | 8.4.2   | 8.4.6   | 8.4.6    |
|-----------------------------------------------|
Note: The * indicates that version isn't true latest due to minimum release age`
    expect(outdatedPackageCount(table)).toBe(3)
  })

  it("is 0 without a table", () => {
    expect(outdatedPackageCount("bun outdated v1.4.4 (38afee6c8)\n")).toBe(0)
  })
})

describe("lastImageScan", () => {
  const answer = (conclusion: string) => ({
    workflow_runs: [
      {
        conclusion,
        updated_at: "2026-12-21T13:56:40Z",
        html_url: "https://github.com/run/1",
      },
    ],
  })

  it.each([
    ["success", true],
    ["failure", false],
    ["cancelled", false],
  ])("reads a run that ended with %s", (conclusion, clean) => {
    expect(lastImageScan(answer(conclusion))).toEqual({
      clean,
      finishedAt: new Date("2026-12-21T13:56:40Z"),
      url: "https://github.com/run/1",
    })
  })

  it("refuses an answer without runs", () => {
    expect(() => lastImageScan({ workflow_runs: [] })).toThrow()
  })
})

describe("outdatedImages", () => {
  const dashboard = (...lines: string[]) => [
    { title: "fix(deps): update packages", body: null },
    { title: "Dependency Dashboard", body: lines.join("\n") },
  ]
  const digest = `sha256:${"a1".repeat(32)}`

  it("names each image with an update once, and no packages or actions", () => {
    expect(
      outdatedImages(
        dashboard(
          ` - \`postgres 17.12-trixie@${digest}\` → [Updates: \`17.12-trixie\`]`,
          ` - \`oven/bun 1.4.5-alpine@${digest}\` → [Updates: \`1.5.0-alpine\`]`,
          ` - \`oven/bun 1.4.5-debian@${digest}\` → [Updates: \`1.5.0-debian\`]`,
          ` - \`axllent/mailpit v1.35.0@${digest}\``,
          " - `ansis ^4.5.0` → [Updates: `^4.6.0`]",
          ` - \`actions/checkout v7.0.1@${"3d".repeat(20)}\` → [Updates: \`v8\`]`,
        ),
      ),
    ).toEqual(["oven/bun", "postgres"])
  })

  it("is empty when all images are current", () => {
    expect(outdatedImages(dashboard(` - \`postgres 17@${digest}\``))).toEqual(
      [],
    )
  })

  it("refuses a dashboard that is missing or lists no images", () => {
    expect(() => outdatedImages([])).toThrow()
    expect(() => outdatedImages(dashboard("nothing here"))).toThrow()
  })
})

describe("formatNotes", () => {
  const now = new Date("2026-12-27T12:00:00Z")
  const someNotes = (overrides: Partial<GateNotes> = {}): GateNotes => ({
    imageScan: {
      clean: true,
      finishedAt: new Date("2026-12-27T06:00:00Z"),
      url: "https://github.com/run/1",
    },
    vulnerablePackages: [],
    outdatedImages: [],
    outdatedPackages: 0,
    ...overrides,
  })

  it("says when all is well", () => {
    const text = formatNotes(someNotes(), now)
    expect(text).toContain("Image-Prüfung vom 27.12.2026 sauber\n")
    expect(text).toContain("npm-Pakete sauber")
    expect(text).toContain("Docker-Images: aktuell")
    expect(text).toContain("Pakete: aktuell")
  })

  it("names what needs attention", () => {
    const text = formatNotes(
      someNotes({
        imageScan: {
          clean: false,
          finishedAt: new Date("2026-12-21T13:56:40Z"),
          url: "https://github.com/run/1",
        },
        vulnerablePackages: ["lodash"],
        outdatedImages: ["oven/bun", "postgres"],
        outdatedPackages: 23,
      }),
      now,
    )
    expect(text).toContain(
      "vom 21.12.2026 ROT: https://github.com/run/1 (seit 5 Tagen nicht gelaufen)",
    )
    expect(text).toContain("Lücken in npm-Paketen: lodash")
    expect(text).toContain("Updates für oven/bun, postgres")
    expect(text).toContain("23 veraltet")
  })

  it("doesn't pass off a missing answer as good news", () => {
    const text = formatNotes(
      {
        imageScan: null,
        vulnerablePackages: null,
        outdatedImages: null,
        outdatedPackages: null,
      },
      now,
    )
    expect(text.match(/konnte nicht geprüft werden/g)).toHaveLength(4)
    expect(text).not.toMatch(/sauber|aktuell/)
  })
})
