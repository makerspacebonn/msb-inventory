/** The roles an account can have (ARCH-015) */
export const ROLES = ["admin", "user"] as const
export type Role = (typeof ROLES)[number]

// The stored role, synced from Kanidm group membership (syncKanidmRole in
// auth.ts). For display; server checks use sessionAccess, which confirms admin
// rights with Kanidm (SEC-010). Safe to use on client and server.
export function isAdmin(user: { role?: string | null } | null | undefined) {
  return user?.role === "admin"
}
