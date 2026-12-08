// Entries from before the login service have these instead of an account
const FORMER_AUTHORS: Record<string, string> = {
  admin: "Admin",
  migration: "Migration",
}

/**
 * Who made a change, as shown to members. Changes stay when an account is
 * deleted; its id then leads to no name. Null when nobody was recorded
 */
export function changeAuthor(
  userId: string | null,
  name: string | null | undefined,
): string | null {
  if (name) return name
  if (!userId) return null
  return FORMER_AUTHORS[userId] ?? "Gelöschter Benutzer"
}
