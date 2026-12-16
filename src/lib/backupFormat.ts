import { getTableColumns, type Table } from "drizzle-orm"
import {
  type CategoryInsert,
  CategoryTable,
  type ChangelogInsert,
  ChangelogTable,
  type DeletedUserInsert,
  DeletedUserTable,
  type ItemGroupInsert,
  type ItemGroupMemberInsert,
  ItemGroupMemberTable,
  ItemGroupTable,
  type ItemInsert,
  ItemTable,
  type ItemViewInsert,
  type LendingInsert,
  LendingTable,
  type LocationInsert,
  LocationTable,
  type SearchCountInsert,
  type SearchSynonymInsert,
  SearchSynonymTable,
  type UserInsert,
  UserTable,
} from "../drizzle/schema"
import { AppError } from "./errors"

// v1 backups (no formatVersion) only contained items and locations;
// v2 had no search counts and item views; v3 had no deleted accounts;
// v4 had no item groups; v5 had no lendings; v6 had no search synonyms
export const BACKUP_FORMAT_VERSION = 7

// Every table in the schema must appear in exactly one of these lists,
// so a new table can't be silently left out of backups.
export const BACKED_UP_TABLES = [
  "users",
  "deleted_users",
  "categories",
  "locations",
  "items",
  "changelog",
  "search_counts",
  "item_views",
  "item_groups",
  "item_group_members",
  "lendings",
  "search_synonyms",
] as const

export const EXCLUDED_TABLES = {
  sessions: "Login sessions are short-lived and tied to the running instance",
  label_printer_memory:
    "The label printers' last known status (PRINT-004): a cache of this installation, refilled by the printers",
  accounts: "OAuth credentials are recreated on the next login",
  verifications: "Short-lived email verification tokens",
  label_sheets:
    "Each user's labels collected for the next print: working state, not inventory data",
  maintenance_tasks:
    "Which one-off data tasks ran on this installation; a restored server runs them itself",
  sent_reminders:
    "Which reminder emails went out (LEND-007): a restore may send today's once more",
  settings:
    "What admins set for this installation (PRIV-009): a restore of inventory data mustn't change who sees locations",
  access_tokens:
    "Members' tokens for AI assistants (AI-006): access, not inventory data; a backup mustn't carry them elsewhere",
  discord_webhook:
    "The Discord webhook (LEND-012) lets anyone post to the channel: access, not inventory data",
  discord_posts:
    "Which Discord messages show which lendings (LEND-012): belongs to the webhook, which isn't backed up either",
} as const

export interface BackupTables {
  users: UserInsert[]
  /** Ids only. Empty in backups before v4 */
  deletedUsers: DeletedUserInsert[]
  categories: CategoryInsert[]
  // Insert types leave out generated ids, but backups keep them: restoring
  // writes the original ids, so references between rows stay valid
  locations: (LocationInsert & { id?: number })[]
  items: ItemInsert[]
  changelog: ChangelogInsert[]
  /** Missing in backups before v3: restoring one keeps the current counts */
  searchCounts?: SearchCountInsert[]
  /** Missing in backups before v3 */
  itemViews?: ItemViewInsert[]
  /** Empty in backups before v5 */
  itemGroups: (ItemGroupInsert & { id?: number })[]
  /** Empty in backups before v5 */
  itemGroupMembers: ItemGroupMemberInsert[]
  /** Empty in backups before v6 */
  lendings: (LendingInsert & { id?: number })[]
  /** Missing in backups before v7: restoring one keeps the current list */
  searchSynonyms?: (SearchSynonymInsert & { id?: number })[]
}

export interface BackupData {
  formatVersion: number
  exportedAt: string
  tables: BackupTables
}

// JSON turns timestamps into strings; Drizzle expects Date objects again
function reviveDates<T>(table: Table, rows: unknown[] | undefined): T[] {
  const dateColumns = Object.entries(getTableColumns(table))
    .filter(([, column]) => column.dataType === "date")
    .map(([key]) => key)

  return (rows ?? []).map((row) => {
    const revived = { ...(row as Record<string, unknown>) }
    for (const key of dateColumns) {
      if (typeof revived[key] === "string") {
        revived[key] = new Date(revived[key] as string)
      }
    }
    return revived as T
  })
}

// Older backups had no categories table; rebuild it from the item values
function deriveCategories(items: ItemInsert[]): CategoryInsert[] {
  const names = new Set<string>()
  for (const item of items) {
    const name = item.category?.trim()
    if (name) names.add(name)
  }
  return [...names].sort().map((name) => ({ name }))
}

export function parseBackupData(json: string): BackupData {
  const raw = JSON.parse(json) as {
    formatVersion?: number
    exportedAt: string
    tables: Partial<Record<keyof BackupTables, unknown[]>>
  }
  const formatVersion = raw.formatVersion ?? 1

  if (formatVersion > BACKUP_FORMAT_VERSION) {
    throw new AppError(
      "INVALID_INPUT",
      `Das Backup hat Format ${formatVersion}, unterstützt wird bis ${BACKUP_FORMAT_VERSION}. Bitte die App aktualisieren.`,
    )
  }

  const items = reviveDates<ItemInsert>(ItemTable, raw.tables.items)

  return {
    formatVersion,
    exportedAt: raw.exportedAt,
    tables: {
      users: reviveDates<UserInsert>(UserTable, raw.tables.users),
      deletedUsers: reviveDates<DeletedUserInsert>(
        DeletedUserTable,
        raw.tables.deletedUsers,
      ),
      categories: raw.tables.categories
        ? reviveDates<CategoryInsert>(CategoryTable, raw.tables.categories)
        : deriveCategories(items),
      locations: reviveDates<LocationInsert>(
        LocationTable,
        raw.tables.locations,
      ),
      items,
      changelog: reviveDates<ChangelogInsert>(
        ChangelogTable,
        raw.tables.changelog,
      ),
      searchCounts: raw.tables.searchCounts as SearchCountInsert[] | undefined,
      itemViews: raw.tables.itemViews as ItemViewInsert[] | undefined,
      itemGroups: reviveDates<ItemGroupInsert>(
        ItemGroupTable,
        raw.tables.itemGroups,
      ),
      itemGroupMembers: reviveDates<ItemGroupMemberInsert>(
        ItemGroupMemberTable,
        raw.tables.itemGroupMembers,
      ),
      lendings: reviveDates<LendingInsert>(LendingTable, raw.tables.lendings),
      searchSynonyms: raw.tables.searchSynonyms
        ? reviveDates<SearchSynonymInsert>(
            SearchSynonymTable,
            raw.tables.searchSynonyms,
          )
        : undefined,
    },
  }
}
