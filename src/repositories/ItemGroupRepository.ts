import { and, asc, eq, getTableColumns, inArray, notInArray } from "drizzle-orm"
import type {
  Item,
  ItemGroup,
  ItemGroupRef,
  ItemGroupWithMembers,
} from "../app/types"
import { type Database, db as defaultDb } from "../db"
import {
  ItemGroupMemberTable,
  type ItemGroupSelect,
  ItemGroupTable,
  ItemTable,
  LocationTable,
} from "../drizzle/schema"

type GroupFields = Partial<Pick<ItemGroup, "name" | "kind" | "memberIds">>

const memberColumns = {
  ...getTableColumns(ItemTable),
  locationName: LocationTable.name,
  groupId: ItemGroupMemberTable.groupId,
}

/** Groups of items that belong together (UX-039) */
export class ItemGroupRepository {
  /** Pass a transaction to make the calls part of it */
  constructor(private readonly db: Database = defaultDb) {}

  async create(fields: Pick<ItemGroup, "name" | "kind">): Promise<ItemGroup> {
    const [row] = await this.db
      .insert(ItemGroupTable)
      .values(fields)
      .returning()
    if (!row) throw new Error("Inserting the group returned nothing")
    return { ...row, memberIds: [] }
  }

  async findById(id: number): Promise<ItemGroup | undefined> {
    const [row] = await this.db
      .select()
      .from(ItemGroupTable)
      .where(eq(ItemGroupTable.id, id))
    return row ? (await this.withMemberIds([row]))[0] : undefined
  }

  /** All groups by name, for choosing one */
  async findAll(): Promise<ItemGroup[]> {
    const rows = await this.db
      .select()
      .from(ItemGroupTable)
      .orderBy(asc(ItemGroupTable.name))
    return this.withMemberIds(rows)
  }

  async findWithMembers(id: number): Promise<ItemGroupWithMembers | undefined> {
    const group = await this.findById(id)
    if (!group) return undefined
    const members = await this.membersOf([id])
    return { ...group, members: members.get(id) ?? [] }
  }

  /** The groups an item is in, each with all its members */
  async findForItem(itemId: number): Promise<ItemGroupWithMembers[]> {
    const rows = await this.db
      .select(getTableColumns(ItemGroupTable))
      .from(ItemGroupTable)
      .innerJoin(
        ItemGroupMemberTable,
        eq(ItemGroupMemberTable.groupId, ItemGroupTable.id),
      )
      .where(eq(ItemGroupMemberTable.itemId, itemId))
      .orderBy(asc(ItemGroupTable.name))
    const groups = await this.withMemberIds(rows)
    const members = await this.membersOf(groups.map(({ id }) => id))
    return groups.map((group) => ({
      ...group,
      members: members.get(group.id) ?? [],
    }))
  }

  /** The groups of each item, for lists of items */
  async refsForItems(itemIds: number[]): Promise<Map<number, ItemGroupRef[]>> {
    const refs = new Map<number, ItemGroupRef[]>()
    if (itemIds.length === 0) return refs
    const rows = await this.db
      .select({
        itemId: ItemGroupMemberTable.itemId,
        id: ItemGroupTable.id,
        name: ItemGroupTable.name,
        kind: ItemGroupTable.kind,
      })
      .from(ItemGroupMemberTable)
      .innerJoin(
        ItemGroupTable,
        eq(ItemGroupTable.id, ItemGroupMemberTable.groupId),
      )
      .where(inArray(ItemGroupMemberTable.itemId, itemIds))
      .orderBy(asc(ItemGroupTable.name))
    for (const { itemId, ...ref } of rows) {
      refs.set(itemId, [...(refs.get(itemId) ?? []), ref])
    }
    return refs
  }

  /**
   * Changes name, kind and members; `memberIds` replaces the members.
   * Items that no longer exist are left out
   */
  async update(
    id: number,
    fields: GroupFields,
  ): Promise<ItemGroup | undefined> {
    const { memberIds, ...columns } = fields
    const [row] = await this.db
      .update(ItemGroupTable)
      .set({ ...columns, updatedAt: new Date() })
      .where(eq(ItemGroupTable.id, id))
      .returning()
    if (!row) return undefined
    if (memberIds) await this.setMembers(id, memberIds)
    return this.findById(id)
  }

  async delete(id: number): Promise<boolean> {
    const deleted = await this.db
      .delete(ItemGroupTable)
      .where(eq(ItemGroupTable.id, id))
      .returning({ id: ItemGroupTable.id })
    return deleted.length > 0
  }

  /** Inserts a deleted group again with its id and its remaining members */
  async restore(group: ItemGroup): Promise<ItemGroup | undefined> {
    await this.db.insert(ItemGroupTable).overridingSystemValue().values({
      id: group.id,
      name: group.name,
      kind: group.kind,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    })
    await this.setMembers(group.id, group.memberIds)
    return this.findById(group.id)
  }

  private async setMembers(groupId: number, memberIds: number[]) {
    const wanted = [...new Set(memberIds)]
    await this.db
      .delete(ItemGroupMemberTable)
      .where(
        and(
          eq(ItemGroupMemberTable.groupId, groupId),
          wanted.length > 0
            ? notInArray(ItemGroupMemberTable.itemId, wanted)
            : undefined,
        ),
      )
    if (wanted.length === 0) return
    const existing = await this.db
      .select({ id: ItemTable.id })
      .from(ItemTable)
      .where(inArray(ItemTable.id, wanted))
    if (existing.length === 0) return
    await this.db
      .insert(ItemGroupMemberTable)
      .values(existing.map(({ id }) => ({ groupId, itemId: id })))
      .onConflictDoNothing()
  }

  private async withMemberIds(rows: ItemGroupSelect[]): Promise<ItemGroup[]> {
    if (rows.length === 0) return []
    const members = await this.db
      .select({
        groupId: ItemGroupMemberTable.groupId,
        itemId: ItemGroupMemberTable.itemId,
      })
      .from(ItemGroupMemberTable)
      .where(
        inArray(
          ItemGroupMemberTable.groupId,
          rows.map(({ id }) => id),
        ),
      )
      .orderBy(
        asc(ItemGroupMemberTable.addedAt),
        asc(ItemGroupMemberTable.itemId),
      )
    return rows.map((row) => ({
      ...row,
      memberIds: members
        .filter(({ groupId }) => groupId === row.id)
        .map(({ itemId }) => itemId),
    }))
  }

  /** The items of each group with their direct location, by name */
  private async membersOf(groupIds: number[]): Promise<Map<number, Item[]>> {
    const members = new Map<number, Item[]>()
    if (groupIds.length === 0) return members
    const rows = await this.db
      .select(memberColumns)
      .from(ItemGroupMemberTable)
      .innerJoin(ItemTable, eq(ItemTable.id, ItemGroupMemberTable.itemId))
      .leftJoin(LocationTable, eq(LocationTable.id, ItemTable.locationId))
      .where(inArray(ItemGroupMemberTable.groupId, groupIds))
      .orderBy(asc(ItemTable.name))
    for (const { groupId, ...item } of rows) {
      members.set(groupId, [...(members.get(groupId) ?? []), item])
    }
    return members
  }
}
