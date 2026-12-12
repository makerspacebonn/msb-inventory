import { QRCodeLabel } from "@components/QRCodeLabel"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"

/** The item's QR code, to download or print as a label */
export function ItemQrDialog({
  item,
  baseUrl,
  open,
  onOpenChange,
}: {
  item: Item
  baseUrl: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR-Code und Etikett</DialogTitle>
          <DialogDescription>
            Führt zu dieser Seite. Zum Aufkleben auf das Item.
          </DialogDescription>
        </DialogHeader>
        <QRCodeLabel
          url={`${baseUrl}/i/${item.id}`}
          name={item.name}
          caption={`ID: ${item.id}`}
          printedId={item.id.toString()}
          fileName={`qr-${item.id}-${item.name.replace(/[^a-zA-Z0-9]/g, "-")}`}
        />
      </DialogContent>
    </Dialog>
  )
}
