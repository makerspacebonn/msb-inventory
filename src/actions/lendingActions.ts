import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { checkDue, checkLending, TAKEN } from "@/src/lib/lending"
import {
  authGuardMiddleware,
  lendingAdminGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LendingRepository } from "@/src/repositories/LendingRepository"

// Borrowing and returning items (LEND-001)

/**
 * Records that the user borrows an item, now or from a start still to come
 * (LEND-004), until the end they entered
 */
export const lendItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        itemId: idSchema,
        // datetime-local values, meant in Bonn; no start: now
        start: z.string().max(20).nullable(),
        due: z.string().max(20),
        // The borrower confirms the end
        promised: z.literal(true),
      }),
    ),
  )
  .handler(async ({ data: { itemId, start, due }, context }) => {
    const item = await new ItemRepository().findById(itemId)
    if (!item) throw new AppError("NOT_FOUND", "Item nicht gefunden")
    // Lending rules of the item (LEND-002)
    if (!item.lendable) {
      throw new AppError("FORBIDDEN", "Dieses Item bleibt im Space.")
    }
    const now = new Date()
    const check = checkLending({ start, due }, now, item.maxLendingDays)
    if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
    const lending = await new LendingRepository().lend(
      { itemId, userId: context.userId, ...check },
      now,
    )
    if (!lending) throw new AppError("CONFLICT", TAKEN)
  })

/**
 * Calls off an announced lending before it starts: one's own, or any for
 * a lending admin (LEND-004)
 */
export const cancelLending = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ lendingId: idSchema })))
  .handler(async ({ data: { lendingId }, context }) => {
    const gone = await new LendingRepository().cancel(
      lendingId,
      context.canManageLendings ? null : context.userId,
      new Date(),
    )
    if (!gone) {
      throw new AppError("NOT_FOUND", "Diese Ankündigung gibt es nicht mehr.")
    }
  })

/** Ends the user's lending of an item */
export const returnItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemId: idSchema })))
  .handler(async ({ data: { itemId }, context }) => {
    const ended = await new LendingRepository().giveBack(
      itemId,
      context.userId,
      new Date(),
    )
    if (!ended) {
      throw new AppError("NOT_FOUND", "Du hast dieses Item nicht ausgeliehen.")
    }
  })

/** What the user has borrowed and not brought back */
export const fetchMyLendings = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async ({ context }) =>
    new LendingRepository().openForUser(context.userId),
  )

/** Every open lending, with who has it, for lending admins (LEND-003) */
export const fetchAllLendings = createServerFn()
  .middleware([lendingAdminGuardMiddleware])
  .handler(() => new LendingRepository().allOpen())

/**
 * Moves the end of a lending, also beyond the item's maximum period: the
 * exception a lending admin can make (LEND-003)
 */
export const changeLendingDue = createServerFn({ method: "POST" })
  .middleware([lendingAdminGuardMiddleware])
  .validator(input(z.object({ lendingId: idSchema, due: z.string().max(20) })))
  .handler(async ({ data: { lendingId, due } }) => {
    const now = new Date()
    const check = checkDue(due, now, null)
    if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
    const result = await new LendingRepository().changeDue(
      lendingId,
      check.dueAt,
      now,
    )
    if (result === "gone") {
      throw new AppError("NOT_FOUND", "Diese Ausleihe ist schon beendet.")
    }
    if (result === "taken") throw new AppError("CONFLICT", TAKEN)
  })
