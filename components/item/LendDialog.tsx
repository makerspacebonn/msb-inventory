import { LendForm } from "@components/lending/LendForm"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { LayersIcon } from "lucide-react"
import { lendItem } from "@/src/actions/lendingActions"
import { bookingsOf, type ItemLendings } from "@/src/lib/lending"

/** A set the item belongs to, to lend as a whole (LEND-006) */
export type ItemSet = { id: number; name: string; itemIds: number[] }

/**
 * Borrowing an item (LEND-001), now or from a later start (LEND-004):
 * until when, confirmed by the borrower. Times are Bonn time, whatever the
 * device's time zone. A part of a set offers the whole set (LEND-006)
 */
export function LendDialog({
  item,
  lendings,
  sets,
  open,
  onOpenChange,
}: {
  item: Pick<Item, "id" | "name" | "maxLendingDays">
  lendings: ItemLendings
  sets: ItemSet[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ausleihen</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            Wann nimmst du „{item.name}“ mit, und bis wann bringst du es zurück?
          </DialogDescription>
        </DialogHeader>
        {sets.map((set) => (
          <Link
            key={set.id}
            to="/lend"
            search={{ items: set.itemIds.join(",") }}
            className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium wrap-anywhere hover:bg-muted"
          >
            <LayersIcon className="size-4 shrink-0" aria-hidden="true" />
            Ganzes Set „{set.name}“ ausleihen ({set.itemIds.length} Teile)
          </Link>
        ))}
        {/* A new form each time it opens, with a fresh default */}
        {open && (
          <LendForm
            items={[
              {
                id: item.id,
                name: item.name,
                lendable: true,
                maxLendingDays: item.maxLendingDays,
                bookings: bookingsOf(lendings),
              },
            ]}
            lend={(wanted) =>
              lendItem({ data: { itemId: item.id, ...wanted } })
            }
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
