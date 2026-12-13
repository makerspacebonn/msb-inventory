import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { db } from "@/src/db"
import { ITEM_GROUP_KINDS } from "@/src/drizzle/schema"
import { notFound } from "@/src/lib/errors"
import { groupFor } from "@/src/lib/hiddenLocations"
import { idSchema, input } from "@/src/lib/input"
import { MAX_LINE_LENGTH, tooLongMessage } from "@/src/lib/textLimits"
import {
  authGuardMiddleware,
  locationAccessMiddleware,
} from "@/src/middleware/authMiddleware"
import { ItemGroupRepository } from "@/src/repositories/ItemGroupRepository"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { tracked, trackedIn } from "@/src/repositories/tracked"

// Groups of items that belong together (UX-039)

const nameSchema = z
  .string()
  .trim()
  .min(1, "Die Gruppe braucht einen Namen")
  .max(MAX_LINE_LENGTH, tooLongMessage(MAX_LINE_LENGTH))
const kindSchema = z.enum(ITEM_GROUP_KINDS)

/** A group with its items, or null */
export const fetchItemGroup = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(input(z.object({ groupId: idSchema })))
  .handler(async ({ data: { groupId }, context }) => {
    const group = await new ItemGroupRepository().findWithMembers(groupId)
    return group ? groupFor(context.seesLocations, group) : null
  })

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
        throw notFound("Item")
      }
      return trackedIn(tx, "itemGroup", context.userId).create({
        name,
        kind,
        memberIds: [itemId],
      })
    }),
  )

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
      throw notFound("Item")
    }
    await tracked("itemGroup", context.userId).update(
      groupId,
      ({ memberIds }) => {
        if (memberIds.includes(itemId) === member) return null
        return {
          memberIds: member
            ? [...memberIds, itemId]
            : memberIds.filter((id) => id !== itemId),
        }
      },
    )
  })

/** Renames a group or changes its kind */
export const updateItemGroup = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(z.object({ groupId: idSchema, name: nameSchema, kind: kindSchema })),
  )
  .handler(async ({ data: { groupId, name, kind }, context }) => {
    await tracked("itemGroup", context.userId).update(groupId, () => ({
      name,
      kind,
    }))
  })

/** Deletes a group; its items stay */
export const deleteItemGroup = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ groupId: idSchema })))
  .handler(async ({ data: { groupId }, context }) => {
    await tracked("itemGroup", context.userId).delete(groupId)
  })
