import { Button } from "@components/ui/button"
import { FileDownIcon, XIcon } from "lucide-react"
import { useId } from "react"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import type { SheetSettingsControls } from "@/src/hooks/useSheetSettings"
import { sheetCount, sheetSummary } from "@/src/lib/labelSheetPrint"
import { LABEL_TEMPLATES } from "@/src/lib/labelSheets"
import { AddEntries } from "./AddEntries"
import { CollectingToggle } from "./CollectingToggle"
import { EntryList } from "./EntryList"
import { PrintAdjustments } from "./PrintAdjustments"
import { StartLabelGrid } from "./StartLabelGrid"

// The four numbered steps of the label page

/** 1. Which label sheet, and the printer correction for it */
export function SheetStep({
  settings,
  outlines,
  onOutlinesChange,
  onTestPage,
  creating,
}: {
  settings: SheetSettingsControls
  outlines: boolean
  onOutlinesChange: (outlines: boolean) => void
  onTestPage: () => void
  creating: boolean
}) {
  const templateSelectId = useId()
  return (
    <section aria-labelledby="sheet-heading" className="space-y-3">
      <h2 id="sheet-heading" className="text-lg font-semibold">
        1. Etikettenbogen
      </h2>
      <label htmlFor={templateSelectId} className="sr-only">
        Bogenvorlage
      </label>
      <select
        id={templateSelectId}
        value={settings.template.id}
        onChange={(e) => settings.setTemplate(e.target.value)}
        className="w-full h-11 rounded-md border border-input bg-background px-3 text-base text-ellipsis"
      >
        {LABEL_TEMPLATES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <PrintAdjustments
        offset={settings.offset}
        onOffsetChange={settings.setOffset}
        outlines={outlines}
        onOutlinesChange={onOutlinesChange}
        onTestPage={onTestPage}
        disabled={creating}
      />
    </section>
  )
}

/** 2. The first free label on a started sheet */
export function StartStep({ settings }: { settings: SheetSettingsControls }) {
  const sheet = useLabelSheet()
  return (
    <section aria-labelledby="start-heading" className="space-y-3">
      <h2 id="start-heading" className="text-lg font-semibold">
        2. Erstes freies Etikett
      </h2>
      <p className="text-sm text-muted-foreground">
        Auf einem angebrochenen Bogen das erste freie Etikett anklicken.
      </p>
      <StartLabelGrid
        template={settings.template}
        start={settings.start}
        labelCount={sheet.labelCount}
        onSelect={settings.setStart}
      />
    </section>
  )
}

/** 3. The labels to print: collect, search and add, change copies */
export function ListStep() {
  const sheet = useLabelSheet()
  return (
    <section aria-labelledby="list-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="list-heading" className="text-lg font-semibold">
          3. Etiketten ({sheet.labelCount})
        </h2>
        {sheet.entries.length > 0 && (
          <Button variant="ghost" size="sm" onClick={sheet.clear}>
            <XIcon className="w-4 h-4 mr-1" />
            Liste leeren
          </Button>
        )}
      </div>
      <CollectingToggle />
      <AddEntries />
      <EntryList entries={sheet.entries} />
    </section>
  )
}

/** 4. Create the PDF */
export function PdfStep({
  settings,
  onCreate,
  creating,
}: {
  settings: SheetSettingsControls
  onCreate: () => void
  creating: boolean
}) {
  const sheet = useLabelSheet()
  const sheets = sheetCount(sheet.labelCount, settings.start, settings.template)
  return (
    <section aria-labelledby="pdf-heading" className="space-y-3">
      <h2 id="pdf-heading" className="text-lg font-semibold">
        4. PDF erstellen
      </h2>
      <Button onClick={onCreate} disabled={creating || sheet.labelCount === 0}>
        <FileDownIcon className="w-4 h-4 mr-2" />
        {creating ? "Erstelle PDF …" : "PDF erstellen"}
      </Button>
      <p className="text-sm text-muted-foreground">
        {sheetSummary(sheet.labelCount, sheets)}
        Beim Drucken „Tatsächliche Größe“ bzw. 100 % wählen, nicht „An Seite
        anpassen“, sonst sitzen die Etiketten nicht auf dem Bogen.
      </p>
    </section>
  )
}
