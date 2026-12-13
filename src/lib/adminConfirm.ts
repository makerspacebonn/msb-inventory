import { z } from "zod/v4"
import type { Role } from "./roles"

/**
 * How long Kanidm's word that someone is an admin counts. After that the app
 * asks Kanidm again before the next admin action (SEC-010)
 */
export const ADMIN_CONFIRM_MINUTES = 15

/** Kanidm's clock and ours may differ a little */
const CLOCK_SKEW_SECONDS = 60

export type AdminCheck = "admin" | "not-admin" | "confirm"

/**
 * Whether a session's admin role still counts. Kanidm decides who is an
 * admin; its answer is trusted for a while, then the app asks again
 */
export function adminCheck({
  role,
  kanidmInUse,
  devLogin,
  kanidmConfirmedAt,
  now,
}: {
  role: string | null | undefined
  /** Kanidm is set up; without it (tests) the stored role counts */
  kanidmInUse: boolean
  /** The local dev login, whose accounts have no Kanidm account */
  devLogin: boolean
  /** When Kanidm last told the app the member's groups; null: never */
  kanidmConfirmedAt: Date | null
  now: Date
}): AdminCheck {
  if (role !== "admin") return "not-admin"
  if (!kanidmInUse) return "admin"
  if (!kanidmConfirmedAt) return devLogin ? "admin" : "not-admin"
  const age = now.getTime() - kanidmConfirmedAt.getTime()
  return age < ADMIN_CONFIRM_MINUTES * 60 * 1000 ? "admin" : "confirm"
}

const idTokenClaims = z.object({
  iat: z.number(),
  groups: z.array(z.string()).optional(),
})

/**
 * Reads the groups claim of a Kanidm id token WITHOUT checking its signature:
 * it came straight from Kanidm's token endpoint over TLS.
 */
function decodeClaims(idToken: string | null | undefined) {
  const payload = idToken?.split(".")[1]
  if (!payload) return null
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
    const claims = idTokenClaims.safeParse(json)
    return claims.success ? claims.data : null
  } catch {
    return null
  }
}

/** When Kanidm issued an id token, null when it isn't usable */
export function idTokenIssuedAt(
  idToken: string | null | undefined,
): Date | null {
  const claims = decodeClaims(idToken)
  return claims ? new Date(claims.iat * 1000) : null
}

/**
 * The role an id token gives: admin for members of the admin group, user for
 * everyone else. Null when the token isn't usable or was issued before
 * `issuedAfter`, so an old token can't stand in for a fresh answer
 */
export function roleFromIdToken(
  idToken: string | null | undefined,
  adminGroup: string,
  issuedAfter: Date,
): Role | null {
  const claims = decodeClaims(idToken)
  if (!claims) return null
  if (claims.iat < issuedAfter.getTime() / 1000 - CLOCK_SKEW_SECONDS) {
    return null
  }
  return claims.groups?.includes(adminGroup) ? "admin" : "user"
}
