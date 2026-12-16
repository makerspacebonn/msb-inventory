import {
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
  sql,
} from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
// Types only: the image runs the migrations with src/drizzle and src/db.ts
// alone, without the rest of the app
import type {
  ChangeType,
  EntityType,
  ItemGroupKind,
  ItemLink,
  ItemProperty,
  JsonObject,
  ParentLocationMarker,
} from "../app/types"

const tsVector = customType<{ data: string }>({
  dataType() {
    return "tsvector"
  },
})
// better-auth required user table with admin plugin fields
export const UserTable = pgTable("users", {
  id: varchar("id").primaryKey(),
  name: varchar("name"),
  email: varchar("email").unique(),
  emailVerified: boolean("email_verified").default(false),
  image: varchar("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  // Admin plugin fields for role-based access control
  role: varchar("role").default("user"),
  banned: boolean("banned").default(false),
  banReason: varchar("ban_reason"),
  banExpires: timestamp("ban_expires"),
  // May manage all lendings (LEND-003), given by an admin; admins may anyway
  canManageLendings: boolean("can_manage_lendings").notNull().default(false),
  /**
   * When an admin's rights were paused because Kanidm didn't confirm them
   * (its login ended); cleared by the next login
   */
  adminLapsedAt: timestamp("admin_lapsed_at"),
})

export type User = InferSelectModel<typeof UserTable>
export type UserInsert = InferInsertModel<typeof UserTable>

// better-auth session management table
export const SessionTable = pgTable("sessions", {
  id: varchar("id").primaryKey(),
  userId: varchar("user_id")
    .notNull()
    .references(() => UserTable.id, { onDelete: "cascade" }),
  token: varchar("token").unique().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  ipAddress: varchar("ip_address"),
  userAgent: varchar("user_agent"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  impersonatedBy: varchar("impersonated_by"),
})

export type Session = InferSelectModel<typeof SessionTable>
export type SessionInsert = InferInsertModel<typeof SessionTable>

// better-auth accounts table for OAuth providers and credentials
export const AccountTable = pgTable("accounts", {
  id: varchar("id").primaryKey(),
  userId: varchar("user_id")
    .notNull()
    .references(() => UserTable.id, { onDelete: "cascade" }),
  accountId: varchar("account_id").notNull(),
  providerId: varchar("provider_id").notNull(), // "kanidm", "credential", etc.
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: varchar("scope"),
  idToken: text("id_token"),
  password: varchar("password"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export type Account = InferSelectModel<typeof AccountTable>
export type AccountInsert = InferInsertModel<typeof AccountTable>

// better-auth verifications table for email verification, password reset tokens
export const VerificationTable = pgTable("verifications", {
  id: varchar("id").primaryKey(),
  identifier: varchar("identifier").notNull(),
  value: varchar("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export type Verification = InferSelectModel<typeof VerificationTable>
export type VerificationInsert = InferInsertModel<typeof VerificationTable>

export const LocationTable = pgTable("locations", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: varchar("name").notNull(),
  description: text("description"),
  parentId: integer("parent_id").references(
    (): AnyPgColumn => LocationTable.id,
  ),
  parentLocationMarker: json().$type<ParentLocationMarker | null>(),
  imagePath: varchar("image_path"),
})

export type LocationSelect = InferSelectModel<typeof LocationTable>
export type LocationInsert = InferInsertModel<typeof LocationTable>

export const ItemTable = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    name: varchar("name").notNull(),
    description: text("description"),
    locationId: integer("location_id").references(
      (): AnyPgColumn => LocationTable.id,
    ),
    parentLocationMarker: json().$type<ParentLocationMarker | null>(),
    imagePath: varchar("image_path"),
    // Further pictures after the main one (imagePath), in their order
    extraImagePaths: varchar("extra_image_paths")
      .array()
      .notNull()
      .default(sql`'{}'::varchar[]`),
    tags: varchar("tags").array(),
    manufacturer: varchar("manufacturer"),
    model: varchar("model"),
    category: varchar("category"),
    links: json().$type<ItemLink[] | null>(),
    // Details only some items have, in their order (UX-057)
    properties: jsonb()
      .$type<ItemProperty[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    morestuff: text("morestuff"),
    // When the item was reported as not being at its location; null: it's there
    missingSince: timestamp("missing_since"),
    // Consumables can be reported as used up (UX-017)
    consumable: boolean("consumable").notNull().default(false),
    // When the item was reported as used up; null: there is some left
    usedUpSince: timestamp("used_up_since"),
    // When someone said they ordered it, and who (STOCK-002); null: nobody
    orderedSince: timestamp("ordered_since"),
    orderedBy: varchar("ordered_by").references(() => UserTable.id, {
      onDelete: "set null",
    }),
    // What the reporter said to reorder, e.g. "blaues PLA, 2 Rollen"
    // (STOCK-003); cleared on refill. null: nothing said
    reorderNote: text("reorder_note"),
    // Lending rules (LEND-002): some items stay in the space; the others
    // may be away for at most this many days, a week unless set otherwise.
    // null: no limit, chosen for the item on purpose
    lendable: boolean("lendable").notNull().default(true),
    maxLendingDays: integer("max_lending_days").default(7),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at"),
    // Tags count like words (UX-061). Weights for the rank: the name most,
    // then tags, then category, manufacturer and model, then the texts.
    // item_tags_text (migration 0017) joins the tags; array_to_string
    // isn't allowed in a generated column. Properties (UX-057) count like
    // manufacturer and model; item_properties_text (migration 0021) joins
    // their names and values
    searchVector: tsVector("search_vector", {
      dimensions: 3,
    }).generatedAlwaysAs(
      (): SQL => sql`setweight(to_tsvector('german', COALESCE(name, '')), 'A') ||
         setweight(to_tsvector('german', item_tags_text(tags)), 'B') ||
         setweight(to_tsvector('german',
           COALESCE(category, '') || ' ' ||
           COALESCE(manufacturer, '') || ' ' ||
           COALESCE(model, '') || ' ' ||
           item_properties_text(properties)), 'C') ||
         setweight(to_tsvector('german',
           COALESCE(description, '') || ' ' ||
           COALESCE(morestuff, '')), 'D')`,
    ),
    searchableText: text("searchable_text").generatedAlwaysAs(
      (): SQL => sql`COALESCE(name, '') || ' ' ||
            COALESCE(description, '') || ' ' ||
            COALESCE(manufacturer, '') || ' ' ||
            COALESCE(model, '') || ' ' ||
            COALESCE(category, '') || ' ' ||
            COALESCE(morestuff, '') || ' ' ||
            item_tags_text(tags) || ' ' ||
            item_properties_text(properties)`,
    ),
  },
  (t) => [
    index("idx_content_search").using("gin", t.searchVector),
    index("idx_searchable_text").using(
      "gin",
      t.searchableText.op("gin_trgm_ops"),
    ),
    index("items_tags_idx").using("gin", t.tags),
    check("items_max_lending_days", sql`${t.maxLendingDays} > 0`),
  ],
)

export type ItemSelect = InferSelectModel<typeof ItemTable>
export type ItemInsert = InferInsertModel<typeof ItemTable>

/** Every kind of changelog entry (ARCH-019); the type checks it's complete */
export const ENTITY_TYPES = [
  "item",
  "location",
  "itemGroup",
  "settings",
  "searchSynonym",
] as const satisfies readonly EntityType[]

export const CHANGE_TYPES = [
  "create",
  "update",
  "delete",
] as const satisfies readonly ChangeType[]

// Fails to compile when a kind is added to the type but not to the list
type AllListed<List extends readonly string[], Type extends string> =
  Exclude<Type, List[number]> extends never ? true : never
const _allEntityTypes: AllListed<typeof ENTITY_TYPES, EntityType> = true
const _allChangeTypes: AllListed<typeof CHANGE_TYPES, ChangeType> = true

export const ChangelogTable = pgTable(
  "changelog",
  {
    id: serial("id").primaryKey(),
    entityType: varchar("entity_type", {
      length: 20,
      enum: ENTITY_TYPES,
    }).notNull(),
    entityId: integer("entity_id").notNull(),
    changeType: varchar("change_type", {
      length: 20,
      enum: CHANGE_TYPES,
    }).notNull(),
    userId: varchar("user_id"), // No FK constraint - allows "admin" for password login
    changedAt: timestamp("changed_at").defaultNow().notNull(),
    beforeValues: json("before_values").$type<JsonObject | null>(),
    afterValues: json("after_values").$type<JsonObject | null>(),
    changedFields: varchar("changed_fields").array(),
    // Entries with the same group were one action and are undone together,
    // e.g. a new location image and the markers moved with it
    groupId: varchar("group_id"),
  },
  (t) => [
    index("idx_changelog_entity").on(t.entityType, t.entityId),
    index("idx_changelog_group").on(t.groupId),
    index("idx_changelog_changed_at").on(t.changedAt),
    // Only known kinds (ARCH-019); the lists match ENTITY_TYPES and
    // CHANGE_TYPES, checked by a test
    check(
      "changelog_entity_type",
      sql`${t.entityType} IN ('item', 'location', 'itemGroup', 'settings', 'searchSynonym')`,
    ),
    check(
      "changelog_change_type",
      sql`${t.changeType} IN ('create', 'update', 'delete')`,
    ),
  ],
)

export type ChangelogSelect = InferSelectModel<typeof ChangelogTable>
export type ChangelogInsert = InferInsertModel<typeof ChangelogTable>

// Curated item categories. items.category stores the name (not an id) so the
// generated search columns keep working; the app keeps both in sync.
export const CategoryTable = pgTable("categories", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  name: varchar("name").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
})

export type CategorySelect = InferSelectModel<typeof CategoryTable>
export type CategoryInsert = InferInsertModel<typeof CategoryTable>

// Number of searches per calendar day in Bonn (YYYY-MM-DD), for the activity
// statistics. Counts only: neither the search text nor who searched is kept
export const SearchCountTable = pgTable("search_counts", {
  day: date("day", { mode: "string" }).primaryKey(),
  count: integer("count").notNull().default(0),
})

/**
 * Accounts an admin deleted, so restoring an older backup doesn't bring them
 * back. Only the random id, which the changelog keeps as well
 */
export const DeletedUserTable = pgTable("deleted_users", {
  userId: varchar("user_id").primaryKey(),
  deletedAt: timestamp("deleted_at").defaultNow().notNull(),
})

export type DeletedUserInsert = InferInsertModel<typeof DeletedUserTable>

/** One-off data tasks that ran at startup, so each runs only once */
export const MaintenanceTaskTable = pgTable("maintenance_tasks", {
  name: varchar("name").primaryKey(),
  doneAt: timestamp("done_at").defaultNow().notNull(),
})

// What admins set for the whole app (PRIV-009): one row, id 1, so changes
// go through the changelog like any other entity and can be undone
export const SettingsTable = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    /** Whether visitors who are not logged in see where things are */
    visitorsSeeLocations: boolean("visitors_see_locations")
      .notNull()
      .default(true),
    updatedAt: timestamp("updated_at"),
  },
  (table) => [check("settings_single_row", sql`${table.id} = 1`)],
)

export type SettingsSelect = InferSelectModel<typeof SettingsTable>

/**
 * Words that mean the same in a search (UX-062): a search for one of them
 * also finds items that only use another. Kept as entered; compared
 * without regard to case
 */
export const SearchSynonymTable = pgTable("search_synonyms", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  words: text("words").array().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at"),
})

// What the server last knew of the label printers and the MQTT broker, so
// it shows right away after a restart (PRINT-004). One row per device and
// one for the broker; the value is checked when it's read back
export const LabelPrinterMemoryTable = pgTable("label_printer_memory", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export type SearchSynonymSelect = InferSelectModel<typeof SearchSynonymTable>
export type SearchSynonymInsert = InferInsertModel<typeof SearchSynonymTable>

export type SearchCountSelect = InferSelectModel<typeof SearchCountTable>
export type SearchCountInsert = InferInsertModel<typeof SearchCountTable>

// Views of an item's page per calendar day in Bonn, for "most viewed" on
// the front page. Counts only, not who viewed. Removed with the item
export const ItemViewTable = pgTable(
  "item_views",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => ItemTable.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.itemId, t.day] }),
    index("idx_item_views_day").on(t.day),
  ],
)

export type ItemViewInsert = InferInsertModel<typeof ItemViewTable>

// Each user's label sheet (src/lib/labelSheetState.ts), so the list and the
// next free label are the same on all their devices. Removed with the user
export const LabelSheetTable = pgTable("label_sheets", {
  userId: varchar("user_id")
    .primaryKey()
    .references(() => UserTable.id, { onDelete: "cascade" }),
  state: json("state").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

// Personal access tokens for AI assistants (AI-006): a member creates one in
// the app and gives it to e.g. Claude Code, which then acts as that member.
// Only the token's SHA-256 is stored; it is shown once, when created
export const AccessTokenTable = pgTable(
  "access_tokens",
  {
    id: serial("id").primaryKey(),
    userId: varchar("user_id")
      .notNull()
      .references(() => UserTable.id, { onDelete: "cascade" }),
    /** What the member called it, e.g. "Claude Code am Laptop" */
    name: varchar("name").notNull(),
    tokenHash: varchar("token_hash").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastUsedAt: timestamp("last_used_at"),
  },
  (t) => [index("idx_access_tokens_user").on(t.userId)],
)

export type AccessTokenSelect = InferSelectModel<typeof AccessTokenTable>

export const ITEM_GROUP_KINDS = [
  "set",
  "system",
] as const satisfies readonly ItemGroupKind[]

// Items that belong together (UX-039). A set is kept together physically,
// a system is parts that fit each other; an item can be in several groups
export const ItemGroupTable = pgTable(
  "item_groups",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: varchar("name").notNull(),
    kind: varchar("kind", { enum: ITEM_GROUP_KINDS }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at"),
  },
  (t) => [check("item_groups_kind", sql`${t.kind} IN ('set', 'system')`)],
)

export type ItemGroupSelect = InferSelectModel<typeof ItemGroupTable>
export type ItemGroupInsert = InferInsertModel<typeof ItemGroupTable>

export const ItemGroupMemberTable = pgTable(
  "item_group_members",
  {
    groupId: integer("group_id")
      .notNull()
      .references(() => ItemGroupTable.id, { onDelete: "cascade" }),
    // Deleting an item takes it out of its groups
    itemId: integer("item_id")
      .notNull()
      .references(() => ItemTable.id, { onDelete: "cascade" }),
    addedAt: timestamp("added_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.groupId, t.itemId] }),
    index("idx_item_group_members_item").on(t.itemId),
  ],
)

export type ItemGroupMemberInsert = InferInsertModel<
  typeof ItemGroupMemberTable
>

// Who borrowed an item, since when and until when (LEND-001). A start
// still to come makes it an announced lending (LEND-004), lent from then on.
// A lending ends when the item comes back; ended lendings stay as history.
// Removed with the item or the user
export const LendingTable = pgTable(
  "lendings",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    itemId: integer("item_id")
      .notNull()
      .references(() => ItemTable.id, { onDelete: "cascade" }),
    // A member's lending, or one to an external party without an account
    // (LEND-005): then their name and how to reach them, and who recorded it
    userId: varchar("user_id").references(() => UserTable.id, {
      onDelete: "cascade",
    }),
    externalName: varchar("external_name", { length: 200 }),
    externalContact: varchar("external_contact", { length: 200 }),
    recordedBy: varchar("recorded_by").references(() => UserTable.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    /** When the borrower said they'd bring it back */
    dueAt: timestamp("due_at").notNull(),
    returnedAt: timestamp("returned_at"),
    /** The same for items lent together, none for one alone (LEND-006) */
    together: uuid("together"),
    /** What items lent together are for, e.g. "Sommerfest" (LEND-010) */
    title: varchar("title", { length: 100 }),
  },
  (t) => [
    // Lendings of an item mustn't overlap; LendingRepository.lend checks
    // that with the item locked (LEND-004)
    index("idx_lendings_item").on(t.itemId),
    // Either a member or an external party with a way to reach them
    check(
      "lendings_member_or_external",
      sql`(${t.userId} IS NULL) = (${t.externalName} IS NOT NULL AND ${t.externalContact} IS NOT NULL)`,
    ),
    index("idx_lendings_user").on(t.userId),
  ],
)

export type LendingSelect = InferSelectModel<typeof LendingTable>
export type LendingInsert = InferInsertModel<typeof LendingTable>

/**
 * Reminder emails already sent (LEND-007), so a restart or a second run
 * doesn't send them again: "before:12", "overdue:12:2026-12-16",
 * "digest:2026-12-16"
 */
export const SentReminderTable = pgTable("sent_reminders", {
  key: varchar("key", { length: 100 }).primaryKey(),
  sentAt: timestamp("sent_at").notNull(),
})

/**
 * The Discord channel's webhook that lendings are posted to (LEND-012).
 * Apart from the settings: it lets anyone post, so it stays out of the
 * changelog and the backups
 */
export const DiscordWebhookTable = pgTable(
  "discord_webhook",
  {
    id: integer("id").primaryKey().default(1),
    url: text("url").notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [check("discord_webhook_single_row", sql`${table.id} = 1`)],
)

export const DISCORD_POST_KINDS = ["lending", "return"] as const

/**
 * What is posted in the Discord channel (LEND-012): one post per lending,
 * or per items lent together, while they are away (`groupKey`, the
 * lendings it lists, its text and photos as sent); and the posts saying things are
 * back, until they are deleted (`deleteAt`)
 */
export const DiscordPostTable = pgTable(
  "discord_posts",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    kind: varchar("kind", { length: 10, enum: DISCORD_POST_KINDS }).notNull(),
    messageId: varchar("message_id", { length: 30 }).notNull(),
    groupKey: varchar("group_key", { length: 50 }),
    lendingIds: integer("lending_ids").array().notNull().default(sql`'{}'`),
    content: text("content").notNull(),
    photos: text("photos").array().notNull().default(sql`'{}'`),
    deleteAt: timestamp("delete_at"),
  },
  (t) => [
    uniqueIndex("idx_discord_posts_group").on(t.groupKey),
    check(
      "discord_posts_kind_fields",
      sql`(${t.kind} = 'lending') = (${t.groupKey} IS NOT NULL AND ${t.deleteAt} IS NULL)`,
    ),
  ],
)

export type DiscordPostSelect = InferSelectModel<typeof DiscordPostTable>
