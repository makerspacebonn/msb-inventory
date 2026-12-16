import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { input } from "@/src/lib/input"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"
import { DiscordRepository } from "@/src/repositories/DiscordRepository"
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

/**
 * Whether lendings are posted to a Discord channel (LEND-012). The address
 * itself never goes back to the browser: it lets anyone post
 */
export const fetchDiscordWebhook = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(async () => ({
    set: (await new DiscordRepository().webhookUrl()) !== null,
  }))

/** Posts lendings to the channel of this webhook from now on */
export const setDiscordWebhook = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .validator(input(z.object({ url: z.string().max(500) })))
  .handler(async ({ data }) => {
    const { parseWebhookUrl } = await import("@/src/lib/discordWebhook")
    const url = parseWebhookUrl(data.url)
    if (!url) {
      throw new AppError(
        "INVALID_INPUT",
        "Das ist keine Webhook-Adresse von Discord (https://discord.com/api/webhooks/…).",
      )
    }
    await new DiscordRepository().setWebhookUrl(url, new Date())
    const { kickDiscordSync } = await import("@/src/lib/discordSync")
    kickDiscordSync()
  })

/** Stops posting lendings to Discord */
export const removeDiscordWebhook = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .handler(() => new DiscordRepository().removeWebhookUrl())
