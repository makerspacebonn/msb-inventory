import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { input } from "@/src/lib/input"
import { log } from "@/src/lib/log"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
import { UserRepository } from "@/src/repositories/UserRepository"

const userIdSchema = z.string().min(1).max(200)

export const fetchUsers = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(() => new UserRepository().findAll())

export const fetchStoredUserData = createServerFn()
  .middleware([adminGuardMiddleware])
  .validator(input(userIdSchema))
  .handler(async ({ data: userId }) => {
    const stored = await new UserRepository().findStoredData(userId)
    if (!stored) throw new AppError("NOT_FOUND", "Konto nicht gefunden")
    return stored
  })

export const removeLogin = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ userId: userIdSchema, loginId: userIdSchema })))
  .handler(async ({ data: { userId, loginId }, context }) => {
    if (!(await new UserRepository().removeLogin(userId, loginId))) {
      throw new AppError("NOT_FOUND", "Verknüpfung nicht gefunden")
    }
    log.info("Login link removed", { userId, by: context.userId })
  })

export const deleteUser = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(userIdSchema))
  .handler(async ({ data: userId, context }) => {
    if (userId === context.userId) {
      throw new AppError(
        "INVALID_INPUT",
        "Dein eigenes Konto kann nur ein anderer Admin löschen.",
      )
    }
    if (!(await new UserRepository().delete(userId))) {
      throw new AppError("NOT_FOUND", "Konto nicht gefunden")
    }
  })

/** Gives or takes the right to manage all lendings (LEND-003) */
export const setLendingRight = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ userId: userIdSchema, allowed: z.boolean() })))
  .handler(async ({ data: { userId, allowed }, context }) => {
    if (!(await new UserRepository().setLendingRight(userId, allowed))) {
      throw new AppError("NOT_FOUND", "Konto nicht gefunden")
    }
    log.info("Lending right changed", { userId, allowed, by: context.userId })
  })
