import { linkOr } from "@components/linkOr"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { MapPinIcon, SearchXIcon } from "lucide-react"
import type { ReactElement } from "react"

/** "Nicht da" asks first: lost, or only put somewhere else (UX-047) */
export function NotHereDialog({
  item,
  disabled,
  onMissing,
  open,
  onOpenChange,
}: {
  item: Item
  disabled: boolean
  onMissing: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const place = item.locationChain?.[0]?.name
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">
            {place ? `Nicht in ${place}?` : "Nicht da?"}
          </DialogTitle>
          <DialogDescription>Sag kurz, was los ist.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2">
          <li>
            <ChoiceButton
              icon={<SearchXIcon />}
              label="Ich finde es nicht"
              hint="Als vermisst melden, alle sehen das"
              disabled={disabled}
              onClick={onMissing}
            />
          </li>
          <li>
            <ChoiceButton
              icon={<MapPinIcon />}
              label="Es liegt woanders"
              hint="Neuen Ort wählen, mit Foto-Markierung"
              link={
                <Link
                  to="/items/$itemId/location/add"
                  params={{ itemId: item.id.toString() }}
                />
              }
            />
          </li>
        </ul>
        <DialogClose asChild>
          <Button variant="ghost" className="h-11">
            Abbrechen
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}

function ChoiceButton({
  icon,
  label,
  hint,
  disabled,
  onClick,
  link,
}: {
  icon: ReactElement
  label: string
  hint: string
  disabled?: boolean
  onClick?: () => void
  link?: ReactElement
}) {
  const content = (
    <>
      {icon}
      <span className="grid min-w-0 text-left">
        <span className="font-semibold">{label}</span>
        <span className="text-sm font-normal whitespace-normal text-muted-foreground">
          {hint}
        </span>
      </span>
    </>
  )
  return (
    <Button
      asChild={link !== undefined}
      variant="outline"
      className="h-auto min-h-14 w-full justify-start py-2"
      disabled={disabled}
      onClick={onClick}
    >
      {linkOr(link, content)}
    </Button>
  )
}
