import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import { Textarea } from "@components/ui/textarea"
import type { Item } from "@server/app/types"
import { type FormEvent, useState } from "react"
import { reportReorder } from "@/src/actions/itemActions"
import { REORDER_NOTE_MAX, reorderSchema } from "@/src/lib/reorderNote"
import { useSaveAndReload } from "../useSaveAndReload"

/**
 * Reports a consumable for reordering, or changes what was said about it
 * (STOCK-003): what exactly to get and where, both optional
 */
export function ReorderDialog({
  item,
  open,
  onOpenChange,
}: {
  item: Pick<Item, "id" | "usedUpSince" | "reorderNote">
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const reported = item.usedUpSince !== null
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {reported ? "Notiz zum Nachbestellen" : "Nachbestellen"}
          </DialogTitle>
          <DialogDescription>
            Was genau fehlt, und wo gibt es das? Beides ist freiwillig.
          </DialogDescription>
        </DialogHeader>
        {/* Made anew each time it opens, so it starts from the saved note */}
        <ReorderForm item={item} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function ReorderForm({
  item,
  onSaved,
}: {
  item: Pick<Item, "id" | "usedUpSince" | "reorderNote">
  onSaved: () => void
}) {
  const reported = item.usedUpSince !== null
  const [note, setNote] = useState(item.reorderNote ?? "")
  const [shopUrl, setShopUrl] = useState("")
  // Said at the field, before anything is sent
  const [shopError, setShopError] = useState<string | null>(null)
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const shop = reorderSchema.shape.shopUrl.safeParse(shopUrl)
    setShopError(shop.success ? null : (shop.error.issues[0]?.message ?? null))
    if (!shop.success) return
    const saved = await save(
      () => reportReorder({ data: { itemId: item.id, note, shopUrl } }),
      reported ? "Notiz gespeichert" : "Danke, zum Nachbestellen gemeldet",
    )
    if (saved) onSaved()
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid gap-1.5">
        <label htmlFor="reorder-note" className="text-sm font-medium">
          Notiz
        </label>
        <Textarea
          id="reorder-note"
          value={note}
          maxLength={REORDER_NOTE_MAX}
          placeholder="z. B. blaues PLA, 2 Rollen"
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="reorder-shop" className="text-sm font-medium">
          Shop-Link
        </label>
        <Input
          id="reorder-shop"
          value={shopUrl}
          inputMode="url"
          autoComplete="off"
          placeholder="https://…"
          aria-invalid={shopError !== null}
          aria-describedby="reorder-shop-hint"
          onChange={(e) => setShopUrl(e.target.value)}
        />
        <p
          id="reorder-shop-hint"
          className={
            shopError
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {shopError ?? "Wird als Bezugsquelle beim Item gespeichert."}
        </p>
      </div>
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={saving}>
          {reported ? "Speichern" : "Melden"}
        </Button>
      </DialogFooter>
    </form>
  )
}
