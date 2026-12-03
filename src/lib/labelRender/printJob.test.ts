import { describe, expect, it } from "vitest"
import { buildPrintJob, MAX_JOB_BYTES } from "./printJob"

const content = {
  link: "https://zeug.makerspacebonn.de/i/1259",
  id: "1259",
  name: "Test Item",
}

const withLabel = (widthPx: number, heightPx: number) => ({
  label: { widthMm: 14, heightMm: 40, widthPx, heightPx, dpi: 203 },
})

function payload(job: ReturnType<typeof buildPrintJob>) {
  if (!job.ok) throw new Error(job.reason)
  return JSON.parse(job.payload)
}

describe("buildPrintJob", () => {
  it.each([
    ["no label size", { label: null }],
    ["a label size in mm only", { label: { widthMm: 14, heightMm: 40 } }],
  ])("sends the old job for a printer with %s", (_, printer) => {
    const job = buildPrintJob(printer, content, "p-1")
    expect(job).toMatchObject({ ok: true, kind: "layout" })
    expect(payload(job)).toEqual({ printId: "p-1", ...content })
  })

  it.each([
    ["P21", 96, 240, 2880],
    ["PM270", 384, 240, 11520],
    ["PM270 strip", 384, 88, 4224],
  ])(
    "sends a %s bitmap with its size, under the MQTT limit",
    (_, w, h, bytes) => {
      const job = buildPrintJob(withLabel(w, h), content, "p-2")
      expect(job).toMatchObject({ ok: true, kind: "bitmap" })
      const body = payload(job)
      expect(body).toMatchObject({ printId: "p-2", widthPx: w, heightPx: h })
      expect(Buffer.from(body.bitmap, "base64")).toHaveLength(bytes)
      expect(Object.keys(body).sort()).toEqual([
        "bitmap",
        "heightPx",
        "printId",
        "widthPx",
      ])
      if (job.ok) expect(job.payload.length).toBeLessThanOrEqual(MAX_JOB_BYTES)
    },
  )

  it("refuses a label size the layout can't fill", () => {
    expect(buildPrintJob(withLabel(96, 40), content, "p-3")).toEqual({
      ok: false,
      reason: "unsupported_size",
    })
  })

  it("refuses a bitmap over the MQTT limit", () => {
    expect(buildPrintJob(withLabel(768, 240), content, "p-4")).toEqual({
      ok: false,
      reason: "too_large",
    })
  })
})
