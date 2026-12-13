import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { ImageOffIcon, MapPinIcon } from "lucide-react"
import { imageUrl } from "@/src/lib/imageUrls"

/**
 * "Is it one of those?" while adding an item (UX-020): similar existing
 * items, each opening the item. The list scrolls so the button to go on
 * with the new item stays in view.
 */
export function SimilarItemsDialog({
  items,
  onDismiss,
  onClose,
}: {
  /** Shown while not null */
  items: Item[] | null
  /** None of them: go on with the new item */
  onDismiss: () => void
  /** Closed without a choice (Escape, close button) */
  onClose: () => void
}) {
  return (
    <Dialog
      open={items !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="flex max-h-[85dvh] flex-col">
        <DialogHeader>
          <DialogTitle>Ist es eins von diesen?</DialogTitle>
          <DialogDescription>
            Diese Items gibt es schon. Tippe auf eins, um es zu öffnen.
          </DialogDescription>
        </DialogHeader>
        <ul
          aria-label="Ähnliche Items"
          className="-mx-2 min-h-0 flex-1 space-y-1 overflow-y-auto px-2"
        >
          {items?.map((item) => (
            <li key={item.id}>
              <SimilarItemRow item={item} />
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={onDismiss}>Keins davon</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SimilarItemRow({ item }: { item: Item }) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      className="flex items-center gap-3 rounded-md p-1.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border bg-muted">
        {item.imagePath ? (
          // The name next to it labels the link, so the image is decorative
          <img
            className="h-full w-full object-cover"
            src={imageUrl("items", item.imagePath, "s")}
            alt=""
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-muted-foreground"
            aria-hidden="true"
          >
            <ImageOffIcon className="h-6 w-6" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-2 text-sm font-semibold leading-snug">
          {item.name}
        </p>
        {item.locationName && (
          <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPinIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.locationName}</span>
          </p>
        )}
      </div>
    </Link>
  )
}
