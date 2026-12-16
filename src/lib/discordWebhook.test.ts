import { describe, expect, it } from "vitest"
import {
  DiscordError,
  discordChannel,
  type LoadPhoto,
  parseWebhookUrl,
  type Send,
} from "./discordWebhook"

const WEBHOOK = "https://discord.com/api/webhooks/123456/abc-DEF_9"

describe("parseWebhookUrl", () => {
  it.each([
    [WEBHOOK, WEBHOOK],
    [` ${WEBHOOK}/ `, WEBHOOK],
    ["https://discordapp.com/api/webhooks/123456/abc-DEF_9", WEBHOOK],
    ["https://ptb.discord.com/api/webhooks/123456/abc-DEF_9", WEBHOOK],
  ])("takes %s", (text, url) => {
    expect(parseWebhookUrl(text)).toBe(url)
  })

  it.each([
    "http://discord.com/api/webhooks/123456/abc",
    "https://evil.example/api/webhooks/123456/abc",
    "https://discord.com.evil.example/api/webhooks/123456/abc",
    "https://discord.com:8443/api/webhooks/123456/abc",
    "https://user@discord.com/api/webhooks/123456/abc",
    "https://discord.com/api/webhooks/123456/abc?wait=true",
    "https://discord.com/api/webhooks/abc/abc",
    "https://discord.com/api/webhooks/123456/abc/messages/1",
    "kein Link",
  ])("refuses %s", (text) => {
    expect(parseWebhookUrl(text)).toBeNull()
  })
})

type Call = {
  url: string
  method: string
  payload: unknown
  /** The uploaded files: name and size */
  files: { name: string; size: number }[]
}

/** A fetch that answers with the given status and body and records calls */
function fakeFetch(status: number, body: unknown = null) {
  const calls: Call[] = []
  const send: Send = async (url, init) => {
    const form = init.body instanceof FormData ? init.body : new FormData()
    const files = [...form.keys()]
      .filter((key) => key.startsWith("files["))
      .flatMap((key) => {
        const file: unknown = form.get(key)
        return file instanceof Blob && "name" in file
          ? [{ name: String(file.name), size: file.size }]
          : []
      })
    calls.push({
      url,
      method: init.method ?? "GET",
      payload: JSON.parse(String(form.get("payload_json") ?? "null")),
      files,
    })
    return new Response(body === null ? null : JSON.stringify(body), {
      status,
    })
  }
  return { send, calls }
}

/** Photos as bytes, three long; "missing.jpg" can't be read */
const loadPhoto: LoadPhoto = async (fileName) =>
  fileName === "missing.jpg" ? null : new Uint8Array([1, 2, 3])

const channelWith = (send: Send) => discordChannel(WEBHOOK, { send, loadPhoto })

describe("discordChannel", () => {
  it("posts without pings, uploads the photos it can read, returns the id", async () => {
    const { send, calls } = fakeFetch(200, { id: "998877" })
    expect(
      await channelWith(send).post({
        content: "Hallo @everyone",
        photos: ["a.jpg", "missing.jpg", "b.jpg"],
      }),
    ).toBe("998877")
    expect(calls).toEqual([
      {
        url: `${WEBHOOK}?wait=true`,
        method: "POST",
        payload: {
          content: "Hallo @everyone",
          allowed_mentions: { parse: [] },
          attachments: [
            { id: 0, filename: "foto-1.jpg" },
            { id: 1, filename: "foto-2.jpg" },
          ],
        },
        files: [
          { name: "foto-1.jpg", size: 3 },
          { name: "foto-2.jpg", size: 3 },
        ],
      },
    ])
  })

  it("replaces all photos when it changes a post", async () => {
    const { send, calls } = fakeFetch(200)
    await channelWith(send).edit("11", { content: "Neu", photos: [] })
    expect(calls[0]?.payload).toMatchObject({ content: "Neu", attachments: [] })
    expect(calls[0]?.files).toEqual([])
  })

  it("edits and deletes its messages", async () => {
    const { send, calls } = fakeFetch(204)
    const channel = channelWith(send)
    expect(await channel.edit("11", { content: "Neu", photos: [] })).toBe(true)
    await channel.remove("11")
    expect(calls.map(({ url, method }) => `${method} ${url}`)).toEqual([
      `PATCH ${WEBHOOK}/messages/11`,
      `DELETE ${WEBHOOK}/messages/11`,
    ])
  })

  it("takes a message deleted in Discord as gone", async () => {
    const channel = channelWith(fakeFetch(404).send)
    expect(await channel.edit("11", { content: "Neu", photos: [] })).toBe(false)
    await expect(channel.remove("11")).resolves.toBeUndefined()
  })

  it("fails with the status only, never the address", async () => {
    const channel = channelWith(fakeFetch(401).send)
    const error = await channel
      .post({ content: "Hallo", photos: [] })
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DiscordError)
    expect(String(error)).not.toContain("abc-DEF_9")
  })

  it("fails when Discord can't be reached", async () => {
    const down: Send = async () => {
      throw new TypeError("fetch failed")
    }
    await expect(
      channelWith(down).post({ content: "Hallo", photos: [] }),
    ).rejects.toThrow(DiscordError)
  })
})
