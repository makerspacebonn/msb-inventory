import { QrCode } from "@components/QrCode"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { LabelContent } from "@/src/lib/labelContent"

/** The item's QR code, to look at and download (UX-060) */
export function ItemQrDialog({
  label,
  open,
  onOpenChange,
}: {
  label: LabelContent
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR-Code</DialogTitle>
          <DialogDescription>Führt zu dieser Seite.</DialogDescription>
        </DialogHeader>
        <QrCode {...label} heading={false} />
      </DialogContent>
    </Dialog>
  )
}
