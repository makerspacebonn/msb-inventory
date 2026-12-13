/**
 * Whether someone may see where things are (PRIV-009): members always,
 * visitors who are not logged in when an admin allows it. Server only
 */
export async function seesLocations(isLoggedIn: boolean): Promise<boolean> {
  if (isLoggedIn) return true
  const { SettingsRepository } = await import(
    "@/src/repositories/SettingsRepository"
  )
  return (await new SettingsRepository().current()).visitorsSeeLocations
}
