export type Item = {
  readonly id: number
  name: string
  description: string | null
  locationChain?: Location[] | undefined | null
  locationId: number | null
  parentLocationMarker?: ParentLocationMarker | null
  /** The main picture, shown in lists */
  imagePath: string | null
  /** Further pictures after the main one, in their order */
  extraImagePaths: string[]
  // Name of the item's direct location; only filled in item lists
  locationName?: string | null
  /** Names of the locations above the direct one, from the top; only in search results (UX-071) */
  locationPath?: string[] | null
  tags: string[] | null
  manufacturer: string | null
  model: string | null
  category: string | null
  links: ItemLink[] | null
  /** Details only some items have, in their order (UX-057) */
  properties: ItemProperty[]
  morestuff: string | null
  /** When it was reported as not being at its location, else null */
  missingSince: Date | null
  /** Something that gets used up, like glue or screws */
  consumable: boolean
  /** Groups the item is in; only filled in search results (UX-039) */
  groups?: ItemGroupRef[]
  /** When it was reported as used up, else null */
  usedUpSince: Date | null
  /** When someone said they ordered it, else null (STOCK-002) */
  orderedSince: Date | null
  /** Who said they ordered it: a user id, else null */
  orderedBy: string | null
  /** What to reorder, as the reporter said it (STOCK-003), else null */
  reorderNote: string | null
  /** Whether it may leave the space (LEND-002) */
  lendable: boolean
  /** How many days it may be away at most; null: no limit */
  maxLendingDays: number | null
  createdAt: Date
  updatedAt: Date | null
}

export type Location = {
  readonly id: number
  name: string
  description: string | null
  imagePath: string | null
  parentId?: number | null
  parentLocationMarker?: ParentLocationMarker | null
}

/** A location that has a photo, e.g. to mark positions on */
export type LocationWithImage = Location & { imagePath: string }

export const hasImage = (location: Location): location is LocationWithImage =>
  location.imagePath !== null

export type ParentLocationMarker = {
  readonly id: number
  y: number
  x: number
}

/** A detail only some items have, e.g. "Durchmesser: 6 mm" (UX-057) */
export type ItemProperty = {
  name: string
  value: string
}

export type ItemLink = {
  url: string
  name: string
  type: string
}

export type PaginatedResult<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

/** What a changelog entry is about; the database accepts only these (ARCH-019) */
export type EntityType =
  "item" | "location" | "itemGroup" | "settings" | "searchSynonym"

/** Words that mean the same in a search (UX-062) */
export type SearchSynonym = {
  id: number
  words: string[]
  createdAt: Date
  updatedAt: Date | null
}

/** What admins set for the whole app (PRIV-009); there is one, with id 1 */
export type Settings = {
  id: number
  visitorsSeeLocations: boolean
  updatedAt: Date | null
}

/** What holds a group of items together (UX-039) */
export type ItemGroupKind = "set" | "system"

/** A group of items that belong together; also its changelog snapshot */
export type ItemGroup = {
  readonly id: number
  name: string
  kind: ItemGroupKind
  /** Ids of the items in the group */
  memberIds: number[]
  createdAt: Date
  updatedAt: Date | null
}

/** A group as named next to an item, e.g. in search results */
export type ItemGroupRef = Pick<ItemGroup, "id" | "name" | "kind">

/** A group with its items and their direct locations */
export type ItemGroupWithMembers = ItemGroup & { members: Item[] }
/** What a changelog entry did; the database accepts only these (ARCH-019) */
export type ChangeType = "create" | "update" | "delete"

/** A value as stored in a JSON column */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type JsonObject = { [key: string]: JsonValue }

export type ChangelogEntry = {
  readonly id: number
  entityType: EntityType
  entityId: number
  changeType: ChangeType
  userId: string | null
  changedAt: Date
  // Entity snapshots, stored as JSON (dates become strings)
  beforeValues: JsonObject | null
  afterValues: JsonObject | null
  changedFields: string[] | null
  /** Entries with the same group are undone together */
  groupId: string | null
}

export type ChangelogEntryWithUser = ChangelogEntry & {
  user: { name: string | null } | null
  entityName: string | null
  /** Whether the item or location still exists, so its page can be opened */
  entityExists: boolean
  /** How many entries are undone together with this one, itself included */
  groupSize: number
}

/** What an undo did; a failed undo throws an AppError */
export type UndoResult = {
  action: "deleted" | "restored"
  newId?: number
  /** How many changelog entries were undone */
  undoneCount?: number
}
