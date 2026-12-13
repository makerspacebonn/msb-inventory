import { Button } from "@components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@components/ui/empty"
import { Link, useLocation } from "@tanstack/react-router"
import { MapPinIcon } from "lucide-react"
import { returnTo } from "@/src/lib/loginReturn"

/** In place of where an item is, for visitors kept from seeing it (PRIV-009) */
export function LocationNeedsLogin() {
  const href = useLocation({ select: (location) => location.href })
  return (
    <Empty className="mt-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MapPinIcon />
        </EmptyMedia>
        <EmptyTitle>Wo es liegt, siehst du nach dem Anmelden</EmptyTitle>
        <EmptyDescription>
          Orte zeigt das Inventar nur Mitgliedern.
        </EmptyDescription>
      </EmptyHeader>
      <Button asChild>
        <Link to="/login" search={returnTo(href)}>
          Anmelden
        </Link>
      </Button>
    </Empty>
  )
}
