/**
 * OPS-002: the next version, from the conventional commits since the last one.
 * A breaking change → major, a feature → minor, anything else → patch. Below
 * 1.0.0 a breaking change is a minor step: in 0.x every minor may break.
 */

export type Bump = "major" | "minor" | "patch"
export type Version = { major: number; minor: number; patch: number }

const HEADER = /^(\w+)(\([^)]*\))?(!)?:/

export function bumpFor(message: string): Bump {
  const header = HEADER.exec(message)
  if (header?.[3] || /^BREAKING[ -]CHANGE:/m.test(message)) return "major"
  if (header?.[1] === "feat") return "minor"
  return "patch"
}

const ORDER: readonly Bump[] = ["patch", "minor", "major"]

/** null: nothing since the last version, so nothing to release */
export function bumpForAll(messages: readonly string[]): Bump | null {
  if (messages.length === 0) return null
  return messages
    .map(bumpFor)
    .reduce((a, b) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b))
}

export function parseVersion(text: string): Version | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(text.trim())
  if (!match) return null
  const [, major, minor, patch] = match
  if (major === undefined || minor === undefined || patch === undefined)
    return null
  return { major: +major, minor: +minor, patch: +patch }
}

export function nextVersion(current: Version, bump: Bump): string {
  const { major, minor, patch } = current
  const effective = bump === "major" && major === 0 ? "minor" : bump
  switch (effective) {
    case "major":
      return `${major + 1}.0.0`
    case "minor":
      return `${major}.${minor + 1}.0`
    case "patch":
      return `${major}.${minor}.${patch + 1}`
    default:
      return effective satisfies never
  }
}
