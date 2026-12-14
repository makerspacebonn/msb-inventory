import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// ARCH-016: code that copies a shared building block instead of using it
// drifts from it (a missing size, a wrong time zone, a raw error text).
// Each check names the one place allowed to do the thing by hand

const ROOT = path.join(__dirname, "../..")

/** App source files, without tests and generated files */
function sourceFiles(...dirs: string[]): string[] {
  return dirs.flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
      .filter(
        (file) =>
          /\.tsx?$/.test(file) &&
          !/\.test\.tsx?$/.test(file) &&
          !file.endsWith(".gen.ts"),
      )
      .map((file) => path.join(dir, file)),
  )
}

/** Files (other than the allowed ones) whose source matches the pattern */
function filesMatching(
  pattern: RegExp,
  { dirs, allowed }: { dirs: string[]; allowed: string[] },
): string[] {
  return sourceFiles(...dirs)
    .filter((file) => !allowed.includes(file))
    .filter((file) =>
      pattern.test(fs.readFileSync(path.join(ROOT, file), "utf8")),
    )
    .sort()
}

const APP = ["src", "components"]
const SCREENS = ["src/routes", "src/context", "src/hooks", "components"]

describe("shared building blocks", () => {
  it("finds the source files", () => {
    expect(sourceFiles(...APP).length).toBeGreaterThan(100)
  })

  it("build image addresses only with imageUrl", () => {
    expect(
      filesMatching(/\/img\/(items|locations)\b|\/img\/\$\{/, {
        dirs: APP,
        allowed: ["src/lib/imageUrls.ts"],
      }),
    ).toEqual([])
  })

  it("format dates and times only in the time modules", () => {
    expect(
      filesMatching(
        /toLocale(Date|Time)String|Intl\.DateTimeFormat|timeZone:/,
        {
          dirs: APP,
          allowed: [
            "src/lib/bonnTime.ts",
            "src/lib/formatMoment.ts",
            "src/lib/lending/bonnCalendar.ts",
          ],
        },
      ),
    ).toEqual([])
  })

  it("show failures with showError or errorMessage, not their raw text", () => {
    expect(
      filesMatching(/\b(error|err|e)\.message\b/, {
        dirs: SCREENS,
        // shadcn's form field shows the form library's own messages
        allowed: ["components/ui/field.tsx"],
      }),
    ).toEqual([])
  })

  it("write page titles with pageTitle", () => {
    expect(
      filesMatching(/MSB Inventar/, {
        dirs: APP,
        allowed: ["src/lib/pageTitle.ts"],
      }),
    ).toEqual([])
  })

  // ARCH-015: so a new reader can't pick its own default or forget the
  // trailing slash again
  it("read settings only through the typed settings modules", () => {
    expect(
      filesMatching(/process\.env/, {
        dirs: APP,
        allowed: [
          "src/server.ts", // hands it to the check at start
          "src/db.ts", // also loaded by scripts and tests
          "src/lib/serverConfig.ts",
          "src/lib/aiConfig.ts",
          "src/lib/log.ts",
        ],
      }),
    ).toEqual([])
  })

  it("save and reload with useSaveAndReload", () => {
    expect(
      filesMatching(/router\.invalidate\(\)/, {
        dirs: SCREENS,
        allowed: [
          "components/useSaveAndReload.ts",
          // Logging out, and the undo with its own outcome states
          "src/routes/__root.tsx",
          "components/LoginEndedDialog.tsx",
          "src/routes/changelog.tsx",
        ],
      }),
    ).toEqual([])
  })
})
