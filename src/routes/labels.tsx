import {
  ListStep,
  PdfStep,
  SheetStep,
  StartStep,
} from "@components/labels/LabelPageSteps"
import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import { useLabelPdf } from "@/src/hooks/useLabelPdf"
import { useSheetSettings } from "@/src/hooks/useSheetSettings"
import { requireLogin } from "@/src/lib/access"
import { titleHead } from "@/src/lib/pageTitle"

export const Route = createFileRoute("/labels")({
  component: LabelsPage,
  beforeLoad: ({ context }) => requireLogin(context),
  head: () => titleHead("Etiketten drucken"),
})

function LabelsPage() {
  const sheet = useLabelSheet()
  const settings = useSheetSettings()
  const [outlines, setOutlines] = useState(false)
  const { creating, createPdf } = useLabelPdf({
    entries: sheet.entries,
    settings,
    outlines,
  })

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold mb-2">Etiketten drucken</h1>
        <p className="text-muted-foreground">
          Erstellt ein PDF mit QR-Code-Etiketten für Items und Orte, passend für
          Etikettenbögen.
        </p>
      </div>
      <SheetStep
        settings={settings}
        outlines={outlines}
        onOutlinesChange={setOutlines}
        onTestPage={() => createPdf("testPage")}
        creating={creating}
      />
      <StartStep settings={settings} />
      <ListStep />
      <PdfStep
        settings={settings}
        onCreate={() => createPdf("labels")}
        creating={creating}
      />
    </div>
  )
}
