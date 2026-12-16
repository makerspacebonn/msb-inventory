// Posts to a Discord channel through its webhook (LEND-012). Only Discord's
// own addresses are accepted, so the server can't be sent elsewhere. The
// transport is passed in, so the job is tested without Discord

import z from "zod/v4"
import type { Message } from "./discordPosts"

const TIMEOUT_MS = 10_000

/** What a webhook can do with its own messages */
export type DiscordChannel = {
  /** Posts a message and returns its id */
  post: (message: Message) => Promise<string>
  /** Changes a message; false when it's no longer there */
  edit: (messageId: string, message: Message) => Promise<boolean>
  /** Deletes a message; one that's already gone counts as deleted */
  remove: (messageId: string) => Promise<void>
}

const WEBHOOK_PATH = /^\/api\/webhooks\/(\d{1,25})\/([\w-]{1,100})\/?$/
const DISCORD_HOSTS = new Set([
  "discord.com",
  "ptb.discord.com",
  "canary.discord.com",
  "discordapp.com",
])

/**
 * The webhook address in a standard form, or null for anything that isn't
 * one of Discord's (https://discord.com/api/webhooks/<id>/<token>)
 */
export function parseWebhookUrl(text: string): string | null {
  let url: URL
  try {
    url = new URL(text.trim())
  } catch {
    return null
  }
  const path = WEBHOOK_PATH.exec(url.pathname)
  if (
    url.protocol !== "https:" ||
    !DISCORD_HOSTS.has(url.hostname) ||
    url.port !== "" ||
    url.username !== "" ||
    url.search !== "" ||
    url.hash !== "" ||
    !path
  ) {
    return null
  }
  return `https://discord.com/api/webhooks/${path[1]}/${path[2]}`
}

const postedSchema = z.object({ id: z.string().regex(/^\d+$/) })

/** Discord refused or couldn't be reached; the status, never the address */
export class DiscordError extends Error {
  constructor(readonly status: number | null) {
    super(`Discord answered ${status ?? "nothing"}`)
  }
}

/** How a request goes out: fetch, or a fake in tests */
export type Send = (url: string, init: RequestInit) => Promise<Response>

/** A photo as uploaded: JPEG bytes, or null when it can't be read */
export type LoadPhoto = (
  fileName: string,
) => Promise<Uint8Array<ArrayBuffer> | null>

/** A channel behind a webhook from parseWebhookUrl */
export function discordChannel(
  webhookUrl: string,
  { send = fetch, loadPhoto }: { send?: Send; loadPhoto: LoadPhoto },
): DiscordChannel {
  const call = async (method: string, path: string, body?: FormData) => {
    try {
      return await send(`${webhookUrl}${path}`, {
        method,
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      throw new DiscordError(null)
    }
  }
  const form = async (message: Message) =>
    formOf(message.content, await loadAll(message.photos, loadPhoto))
  return {
    async post(message) {
      const response = await call("POST", "?wait=true", await form(message))
      if (!response.ok) throw new DiscordError(response.status)
      const posted = postedSchema.safeParse(await response.json())
      if (!posted.success) throw new DiscordError(response.status)
      return posted.data.id
    },
    async edit(messageId, message) {
      const response = await call(
        "PATCH",
        `/messages/${messageId}`,
        await form(message),
      )
      if (response.status === 404) return false
      if (!response.ok) throw new DiscordError(response.status)
      return true
    },
    async remove(messageId) {
      const response = await call("DELETE", `/messages/${messageId}`)
      if (response.status === 404) return
      if (!response.ok) throw new DiscordError(response.status)
    },
  }
}

/** The photos that could be read, in their order */
async function loadAll(
  fileNames: string[],
  loadPhoto: LoadPhoto,
): Promise<Uint8Array<ArrayBuffer>[]> {
  const photos = await Promise.all(fileNames.map(loadPhoto))
  return photos.filter((photo) => photo !== null)
}

/**
 * What Discord gets: the text, and the photos uploaded as attachments,
 * which it shows as a gallery. Links in the text are in <…>, so they show
 * no previews. On a change the attachments listed replace all earlier ones
 */
function formOf(content: string, photos: Uint8Array<ArrayBuffer>[]): FormData {
  const names = photos.map((_, index) => `foto-${index + 1}.jpg`)
  const form = new FormData()
  form.append(
    "payload_json",
    JSON.stringify({
      content,
      // Item names can't ping anyone
      allowed_mentions: { parse: [] },
      attachments: names.map((filename, id) => ({ id, filename })),
    }),
  )
  photos.forEach((photo, index) => {
    form.append(
      `files[${index}]`,
      new Blob([photo], { type: "image/jpeg" }),
      names[index],
    )
  })
  return form
}
