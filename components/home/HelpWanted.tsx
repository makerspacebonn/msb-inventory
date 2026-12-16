import { HomeSection } from "@components/home/HomeSection"
import { ItemRowLink } from "@components/item/ItemRowLink"
import { Button } from "@components/ui/button"
import { XIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { hideHelpWanted } from "@/src/actions/homeActions"
import type { HelpReason } from "@/src/lib/homePage"
import type { HomeItem } from "@/src/repositories/HomeRepository"

/** Where hiding was kept before it moved to a cookie */
const OLD_HIDDEN_KEY = "msb-home-help-hidden"

const NEEDS: Record<HelpReason, string> = {
  photo: "Braucht ein Foto",
  location: "Braucht einen Ort",
}

/**
 * A few items that lack a photo or a location, for members with a minute
 * to spare (UX-058). Never a total; once closed, hidden on this device
 * for a week
 */
export function HelpWanted({
  items,
}: {
  items: (HomeItem & { reason: HelpReason })[]
}) {
  const [hidden, setHidden] = useState(false)
  // Hidden before the cookie: move it over once
  useEffect(() => {
    if (localStorage.getItem(OLD_HIDDEN_KEY) !== "1") return
    setHidden(true)
    hideHelpWanted().then(() => localStorage.removeItem(OLD_HIDDEN_KEY))
  }, [])
  const hide = () => {
    setHidden(true)
    void hideHelpWanted()
  }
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
