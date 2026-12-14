import { useState } from "react"
import { toast } from "sonner"
import { fetchLabelData } from "@/src/actions/labelActions"
import type { LabelEntry } from "@/src/context/LabelSheetContext"
import {
  labelDataRequest,
  type PdfKind,
  pdfFileName,
  pdfLook,
  sheetLabels,
} from "@/src/lib/labelSheetPrint"
import { nextFreeLabel } from "@/src/lib/labelSheets"
import type { SheetSettingsControls } from "./useSheetSettings"

/** Creates and downloads the label PDF or a test page; `creating` while busy */
export function useLabelPdf({
  entries,
  settings,
  outlines,
}: {
  entries: LabelEntry[]
  settings: SheetSettingsControls
  outlines: boolean
}) {
  const [creating, setCreating] = useState(false)
  const { template, start, offset } = settings

  const createPdf = async (kind: PdfKind) => {
    setCreating(true)
    try {
      const data = await fetchLabelData({
        data: labelDataRequest(entries, kind),
      })
      const { labels, missing } = sheetLabels(
        kind === "labels" ? entries : [],
        data,
        window.location.origin,
      )

      const { createLabelSheetPdf } = await import("@/src/lib/labelPdf")
      const pdf = await createLabelSheetPdf({
        template,
        labels,
        startIndex: start,
        offset,
        ...pdfLook(kind, outlines),
      })
      download(pdf, pdfFileName(kind, template, new Date()))

      if (missing.length > 0) {
        toast.warning(
          `Nicht mehr vorhanden, übersprungen: ${missing.join(", ")}`,
        )
      }
      if (kind === "labels" && labels.length > 0) {
        settings.setStart(nextFreeLabel(labels.length, start, template))
        toast.success(
          "PDF erstellt. Beim Drucken „Tatsächliche Größe“ (100 %) wählen.",
        )
      }
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: runs in the browser
      console.error(error)
      toast.error("Das PDF konnte nicht erstellt werden")
    } finally {
      setCreating(false)
    }
  }

  return { creating, createPdf }
}

function download(file: Blob, fileName: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
