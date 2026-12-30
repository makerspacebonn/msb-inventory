import { HomeSection, MoreLink } from "@components/home/HomeSection"
import { Button } from "@components/ui/button"
import { Link } from "@tanstack/react-router"
import { XIcon } from "lucide-react"
import { useState } from "react"
import { markGuidesSeen } from "@/src/actions/guideActions"
import { GUIDE_IDS, type Guide, guideFile, playingTime } from "@/src/lib/guides"

/**
 * The how-to videos this device hasn't watched yet; can be hidden, and is
 * gone once all are watched (UX-085)
 */
export function GuidesToWatch({ guides }: { guides: Guide[] }) {
  const [hidden, setHidden] = useState(false)
  if (hidden || guides.length === 0) return null
  const hide = () => {
    setHidden(true)
    void markGuidesSeen({ data: GUIDE_IDS })
  }
  return (
    <HomeSection
      id="home-guides"
      title="So geht’s"
      className="rounded-xl bg-muted p-4"
      more={
        <span className="-mr-2 flex items-center gap-x-2">
          <MoreLink to="/guides">Alle Anleitungen</MoreLink>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Anleitungen ausblenden"
            onClick={hide}
          >
            <XIcon aria-hidden="true" />
          </Button>
        </span>
      }
    >
      <ul className="grid gap-3">
        {guides.map(({ id, title, seconds }) => (
          <li key={id}>
            <Link
              to="/guides"
              hash={id}
              className="group flex items-center gap-3"
            >
              <img
                src={guideFile(id, "jpg")}
                alt=""
                loading="lazy"
                className="aspect-video w-28 shrink-0 rounded-md object-cover"
              />
              <span className="grid">
                <span className="font-medium group-hover:underline">
                  {title}
                </span>
                <span className="text-sm text-muted-foreground">
                  Video, {playingTime(seconds)} min
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}
