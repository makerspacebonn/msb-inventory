import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { input } from "@/src/lib/input"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
import {
  SETTINGS_ID,
  SettingsRepository,
} from "@/src/repositories/SettingsRepository"
import { tracked } from "@/src/repositories/tracked"

// What admins set for the whole app (PRIV-009)

export const fetchSettings = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(() => new SettingsRepository().current())

/** Whether visitors who are not logged in see where things are */
export const setVisitorsSeeLocations = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ allowed: z.boolean() })))
  .handler(async ({ data: { allowed }, context }) => {
    await tracked("settings", context.userId).update(SETTINGS_ID, () => ({
      visitorsSeeLocations: allowed,
    }))
  })
