import { ActionBarFrame } from "@components/ActionBar"
import { linkOr } from "@components/linkOr"
import { Button } from "@components/ui/button"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import {
  CheckIcon,
  MapPinIcon,
  PackageCheckIcon,
  PackageXIcon,
  PencilIcon,
  SearchXIcon,
} from "lucide-react"
import { type ReactElement, useState } from "react"
import { setItemMissing, setItemUsedUp } from "@/src/actions/itemActions"
import {
  type BarAction,
  type BarLook,
  barButtons,
} from "@/src/lib/itemBarActions"
import type { ItemLendings } from "@/src/lib/lending"
import { useSaveAndReload } from "../useSaveAndReload"
import { ItemMoreMenu } from "./ItemMoreMenu"
import type { ItemSet } from "./LendDialog"
import { NotHereDialog } from "./NotHereDialog"
import { ReorderDialog } from "./ReorderDialog"

/** A bar button's text and icon, and either what it does or where it leads */
type ButtonDoes = {
  label: string
  icon: ReactElement
} & (
  | { onClick: () => void; link?: never }
  | { link: ReactElement; onClick?: never }
)

/**
 * What logged-in users do with an item, kept at the bottom of the screen
 * (UX-044): the frequent actions as buttons, the rare ones in "Mehr"
 */
export function ItemActionBar({
  item,
  baseUrl,
  groupIds,
  lendings,
  sets,
  onDelete,
  onDeleteLocation,
}: {
  item: Item
  baseUrl: string
  /** Groups the item is in already */
  groupIds: number[]
  /** Someone has borrowed it (LEND-001) */
  lendings: ItemLendings
  sets: ItemSet[]
  onDelete: () => Promise<boolean>
  onDeleteLocation: () => Promise<boolean>
}) {
  const { saving, save } = useSaveAndReload()
  const [askNotHere, setAskNotHere] = useState(false)
  const [askReorder, setAskReorder] = useState(false)

  const hasLocation = item.locationId !== null
  const report = (run: () => Promise<unknown>, thanks: string) => ({
    onClick: () => save(run, thanks),
  })
  const itemId = item.id
  // What each button says and does
  const buttons: Record<BarAction, ButtonDoes> = {
    found: {
      label: "Wieder da",
      icon: <CheckIcon />,
      ...report(
        () => setItemMissing({ data: { itemId, missing: false } }),
        "Danke, Meldung entfernt",
      ),
    },
    elsewhere: {
      label: "Woanders",
      icon: <MapPinIcon />,
      link: (
        <Link
          to="/items/$itemId/location/add"
          params={{ itemId: itemId.toString() }}
        />
      ),
    },
    refilled: {
      label: "Wieder aufgefüllt",
      icon: <PackageCheckIcon />,
      ...report(
        () => setItemUsedUp({ data: { itemId, usedUp: false } }),
        "Danke, als aufgefüllt vermerkt",
      ),
    },
    reorder: {
      label: "Nachbestellen",
      icon: <PackageXIcon />,
      // Asks what to get and where first (STOCK-003)
      onClick: () => setAskReorder(true),
    },
    notHere: {
      label: "Nicht da",
      icon: <SearchXIcon />,
      onClick: () => setAskNotHere(true),
    },
    edit: {
      label: "Bearbeiten",
      icon: <PencilIcon />,
      link: <Link to="/items/add" search={{ itemId }} />,
    },
  }

  return (
    <ActionBarFrame>
      {barButtons({
        missing: item.missingSince !== null,
        usedUp: item.usedUpSince !== null,
        consumable: item.consumable,
        hasLocation,
      }).map(({ action, look }) => (
        <BarButtonView
          key={action}
          look={look}
          does={buttons[action]}
          disabled={saving}
        />
      ))}
      <ItemMoreMenu
        item={item}
        baseUrl={baseUrl}
        groupIds={groupIds}
        lendings={lendings}
        sets={sets}
        onDelete={onDelete}
        onDeleteLocation={onDeleteLocation}
      />
      <NotHereDialog
        item={item}
        disabled={saving}
        // A failed report keeps the question open, to try again
        onMissing={() =>
          save(
            () => setItemMissing({ data: { itemId, missing: true } }),
            "Danke, als vermisst gemeldet",
          ).then((saved) => saved && setAskNotHere(false))
        }
        open={askNotHere}
        onOpenChange={setAskNotHere}
      />
      <ReorderDialog
        item={item}
        open={askReorder}
        onOpenChange={setAskReorder}
      />
    </ActionBarFrame>
  )
}

function BarButtonView({
  look,
  does,
  disabled,
}: {
  look: BarLook
  does: ButtonDoes
  disabled: boolean
}) {
  const content = (
    <>
      {does.icon}
      {look !== "icon" && does.label}
    </>
  )
  return (
    <Button
      asChild={does.link !== undefined}
      variant={look === "primary" ? "default" : "outline"}
      className={look === "icon" ? "h-12 w-12" : "h-12 flex-1"}
      aria-label={look === "icon" ? does.label : undefined}
      disabled={does.link ? undefined : disabled}
      onClick={does.onClick}
    >
      {linkOr(does.link, content)}
    </Button>
  )
}
