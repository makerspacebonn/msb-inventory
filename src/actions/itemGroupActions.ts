import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import type { ItemGroup } from "@/src/app/types"
import { db } from "@/src/db"
import { ITEM_GROUP_KINDS } from "@/src/drizzle/schema"
import { AppError } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { MAX_LINE_LENGTH, tooLongMessage } from "@/src/lib/textLimits"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"
import { recordChange } from "@/src/repositories/ChangelogRepository"
import { ItemGroupRepository } from "@/src/repositories/ItemGroupRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"

// Groups of items that belong together (UX-039)

const nameSchema = z
  .string()
  .trim()
  .min(1, "Die Gruppe braucht einen Namen")
  .max(MAX_LINE_LENGTH, tooLongMessage(MAX_LINE_LENGTH))
const kindSchema = z.enum(ITEM_GROUP_KINDS)

const notFound = () => new AppError("NOT_FOUND", "Gruppe nicht gefunden")

/** A group with its items, or null */
export const fetchItemGroup = createServerFn()
  .validator(input(z.object({ groupId: idSchema })))
  .handler(
    async ({ data: { groupId } }) =>
      (await new ItemGroupRepository().findWithMembers(groupId)) ?? null,
  )

/** All groups by name, to add an item to one */
export const fetchItemGroups = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(() => new ItemGroupRepository().findAll())

/** Creates a group with the item it was started from as first member */
export const createItemGroup = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(z.object({ name: nameSchema, kind: kindSchema, itemId: idSchema })),
  )
  .handler(async ({ data: { name, kind, itemId }, context }) =>
    db.transaction(async (tx) => {
      if (!(await new ItemRepository(tx).findById(itemId))) {
        throw new AppError("NOT_FOUND", "Item nicht gefunden")
      }
      const groups = new ItemGroupRepository(tx)
      const created = await groups.create({ name, kind })
      const group = await groups.update(created.id, { memberIds: [itemId] })
      if (!group) throw notFound()
      await recordChange(
        {
          entityType: "itemGroup",
          entityId: group.id,
          changeType: "create",
          userId: context.userId,
          before: null,
          after: group,
          changedFields: Object.keys(group),
        },
        tx,
      )
      return group
    }),
  )

/**
 * Changes a group and logs it. `change` gets the group as it is and returns
 * the fields to change, or null when nothing changes
 */
async function changeGroup(
  groupId: number,
  userId: string | null,
  change: (group: ItemGroup) => Partial<ItemGroup> | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const groups = new ItemGroupRepository(tx)
    const before = await groups.findById(groupId)
    if (!before) throw notFound()
    const fields = change(before)
    if (!fields) return
    const after = await groups.update(groupId, fields)
    if (!after) throw notFound()
    const changedFields = Object.keys(fields).filter(
      (key) =>
        JSON.stringify(before[key as keyof ItemGroup]) !==
        JSON.stringify(after[key as keyof ItemGroup]),
    )
    if (changedFields.length === 0) return
    await recordChange(
      {
        entityType: "itemGroup",
        entityId: groupId,
        changeType: "update",
        userId,
        before,
        after,
        changedFields,
      },
      tx,
    )
  })
}

/** Puts an item into a group or takes it out; repeating changes nothing */
export const setItemGroupMember = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({ groupId: idSchema, itemId: idSchema, member: z.boolean() }),
    ),
  )
  .handler(async ({ data: { groupId, itemId, member }, context }) => {
    if (member && !(await new ItemRepository().findById(itemId))) {
      throw new AppError("NOT_FOUND", "Item nicht gefunden")
    }
    await changeGroup(groupId, context.userId, ({ memberIds }) => {
      if (memberIds.includes(itemId) === member) return null
      return {
        memberIds: member
          ? [...memberIds, itemId]
          : memberIds.filter((id) => id !== itemId),
      }
    })
  })

/** Renames a group or changes its kind */
export const updateItemGroup = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(z.object({ groupId: idSchema, name: nameSchema, kind: kindSchema })),
  )
  .handler(async ({ data: { groupId, name, kind }, context }) => {
    await changeGroup(groupId, context.userId, () => ({ name, kind }))
  })

/** Deletes a group; its items stay */
export const deleteItemGroup = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ groupId: idSchema })))
  .handler(async ({ data: { groupId }, context }) => {
    await db.transaction(async (tx) => {
      const groups = new ItemGroupRepository(tx)
      const before = await groups.findById(groupId)
      if (!before) throw notFound()
      await groups.delete(groupId)
      await recordChange(
        {
          entityType: "itemGroup",
          entityId: groupId,
          changeType: "delete",
          userId: context.userId,
          before,
          after: null,
          changedFields: Object.keys(before),
        },
        tx,
      )
    })
  })
