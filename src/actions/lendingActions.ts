import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { checkDue } from "@/src/lib/lending"
import {
  authGuardMiddleware,
  lendingAdminGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import { LendingRepository } from "@/src/repositories/LendingRepository"

// Borrowing and returning items (LEND-001)

/** Records that the user borrows an item now, until the end they entered */
export const lendItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        itemId: idSchema,
        // A datetime-local value, meant in Bonn
        due: z.string().max(20),
        // The borrower confirms the end
        promised: z.literal(true),
      }),
    ),
  )
  .handler(async ({ data: { itemId, due }, context }) => {
    const item = await new ItemRepository().findById(itemId)
    if (!item) throw new AppError("NOT_FOUND", "Item nicht gefunden")
    // Lending rules of the item (LEND-002)
    if (!item.lendable) {
      throw new AppError("FORBIDDEN", "Dieses Item bleibt im Space.")
    }
    const check = checkDue(due, new Date(), item.maxLendingDays)
    if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
    const lending = await new LendingRepository().lend({
      itemId,
      userId: context.userId,
      dueAt: check.dueAt,
    })
    if (!lending) {
      throw new AppError("CONFLICT", "Das Item ist schon ausgeliehen.")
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
    const check = checkDue(due, new Date(), null)
    if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
    if (!(await new LendingRepository().changeDue(lendingId, check.dueAt))) {
      throw new AppError("NOT_FOUND", "Diese Ausleihe ist schon beendet.")
    }
  })
