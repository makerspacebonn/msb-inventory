import type { BackupTables } from "./backupFormat"

type Lending = BackupTables["lendings"][number]

/**
 * The lendings of a backup that can come back, given the users there are now
 * (ARCH-018). Those of accounts that were deleted can't: their borrower is
 * gone. External ones (LEND-005, no borrower account) stay, without who
 * recorded them if that account is gone
 */
export function restorableLendings(
  lendings: Lending[],
  userIds: ReadonlySet<string>,
): Lending[] {
  const known = (id: string | null | undefined) => id != null && userIds.has(id)
  return lendings
    .filter(({ userId }) => userId == null || known(userId))
    .map((lending) => ({
      ...lending,
      recordedBy: known(lending.recordedBy) ? lending.recordedBy : null,
    }))
}
