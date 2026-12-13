import { HomeSection } from "@components/home/HomeSection"
import { ItemRowLink } from "@components/item/ItemRowLink"
import { Button } from "@components/ui/button"
import { XIcon } from "lucide-react"
import { useSyncExternalStore } from "react"
import type { HelpReason } from "@/src/lib/homePage"
import type { HomeItem } from "@/src/repositories/HomeRepository"

const HIDDEN_KEY = "msb-home-help-hidden"
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

const isHidden = () => localStorage.getItem(HIDDEN_KEY) === "1"

function hide() {
  localStorage.setItem(HIDDEN_KEY, "1")
  for (const listener of listeners) listener()
}

const NEEDS: Record<HelpReason, string> = {
  photo: "Braucht ein Foto",
  location: "Braucht einen Ort",
}

/**
 * A few items that lack a photo or a location, for members with a minute
 * to spare (UX-058). Never a total, and hidden for good on this device
 * once closed
 */
export function HelpWanted({
  items,
}: {
  items: (HomeItem & { reason: HelpReason })[]
}) {
  // Shown until the browser says otherwise: the server can't know
  const hidden = useSyncExternalStore(subscribe, isHidden, () => false)
  if (hidden || items.length === 0) return null
  return (
    <HomeSection
      id="home-help"
      title="Kurz mithelfen"
      className="rounded-xl bg-muted p-4"
      more={
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2"
          aria-label="Kurz mithelfen ausblenden"
          onClick={hide}
        >
          <XIcon aria-hidden="true" />
        </Button>
      }
    >
      <p className="text-muted-foreground">Drei Dinge, je eine halbe Minute.</p>
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.id}>
            <ItemRowLink item={item} className="py-2">
              <span className="text-sm text-muted-foreground">
                {NEEDS[item.reason]}
              </span>
            </ItemRowLink>
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}
