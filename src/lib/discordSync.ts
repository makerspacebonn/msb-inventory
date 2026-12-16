// The Discord job with its real parts, server only (LEND-012)

import sharp from "sharp"
import { db } from "../db"
import { DiscordRepository } from "../repositories/DiscordRepository"
import { syncDiscord } from "./discordJob"
import { discordChannel } from "./discordWebhook"
import { log } from "./log"
import { oneAtATime, processQueue } from "./oneAtATime"
import { resolveInside } from "./safePath"
import { savedFolder, serverConfig } from "./serverConfig"

/** Longest side of a photo uploaded with a post, as in item lists */
const PHOTO_SIDE = 600

/**
 * An item photo as uploaded to Discord: shrunk and as JPEG; null when the
 * file is missing or can't be decoded, so the post goes out without it
 */
async function loadPhoto(
  fileName: string,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const file = resolveInside(savedFolder("items"), fileName)
  if (!file) return null
  try {
    const jpeg = await sharp(file)
      .rotate()
      .resize(PHOTO_SIDE, PHOTO_SIDE, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toBuffer()
    return new Uint8Array(jpeg)
  } catch (error) {
    log.warn("A photo for Discord couldn't be read", { error })
    return null
  }
}

/**
 * Brings the channel in line, one run at a time in the whole server, so a
 * lending is never posted twice; nothing without a webhook
 */
export const syncDiscordNow = oneAtATime(async (): Promise<number> => {
  const store = new DiscordRepository(db)
  const url = await store.webhookUrl()
  if (!url) return 0
  return syncDiscord({
    store,
    channel: discordChannel(url, { loadPhoto }),
    baseUrl: serverConfig().baseUrl,
    now: new Date(),
  })
}, processQueue("discord"))

/**
 * Starts a run after a lending changed, without waiting for it: Discord
 * being slow or down never holds up or undoes the lending
 */
export function kickDiscordSync(): void {
  syncDiscordNow().catch((error: unknown) => {
    log.error("Posting lendings to Discord failed", { error })
  })
}
