import { ConfirmDialog } from "@components/ConfirmDialog"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { LabelPreview } from "@/components/LabelPreview"
import {
  LabelPrinterChoice,
  rememberPrinter,
} from "@/components/LabelPrinterChoice"
import { printLabelFn } from "@/src/actions/printActions"
import type { LabelContent } from "@/src/lib/labelContent"
import {
  labelPixelSize,
  type PrinterOption,
} from "@/src/lib/labelPrinterTargets"
import { showError } from "@/src/lib/showError"

/**
 * Prints the label of an item or a location on a label printer (UX-060):
 * choose the printer, see the label, print. Opened by its `trigger` or
 * from outside with `open`/`onOpenChange`
 */
export function PrintLabelDialog({
  label: { url, name, caption, printedId },
  trigger,
  open,
  onOpenChange,
}: {
  label: LabelContent
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [printer, setPrinter] = useState<PrinterOption | null>(null)
  const labelSize = printer ? labelPixelSize(printer) : null

  const print = async () => {
    if (!printer) return false
    try {
      await printLabelFn({
        data: {
          link: url,
          name,
          id: printedId,
          target: { device: printer.device, printerId: printer.printerId },
        },
      })
      rememberPrinter(printer)
      toast.success("Etikett gedruckt")
    } catch (error) {
      showError(error, "Das Etikett konnte nicht gedruckt werden.")
      return false
    }
  }

  return (
    <ConfirmDialog
      title="Etikett drucken?"
      description={`Ein Etikett mit QR-Code für „${name}“ (${caption}) wird an den Labeldrucker gesendet.`}
      confirmLabel="Drucken"
      destructive={false}
      canConfirm={printer !== null}
      onConfirm={print}
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
    >
      <LabelPrinterChoice selected={printer} onSelect={setPrinter} />
      {labelSize && (
        <LabelPreview
          content={{ link: url, id: printedId, name }}
          widthPx={labelSize.widthPx}
          heightPx={labelSize.heightPx}
        />
      )}
    </ConfirmDialog>
  )
}
