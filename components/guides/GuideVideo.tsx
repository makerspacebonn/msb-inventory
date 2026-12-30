import { type SyntheticEvent, useRef } from "react"
import { markGuidesSeen } from "@/src/actions/guideActions"
import { type Guide, guideFile, isWatched, playingTime } from "@/src/lib/guides"

/** One how-to video; once watched, the home page no longer offers it (UX-085) */
export function GuideVideo({ guide }: { guide: Guide }) {
  const { id, title, summary, seconds } = guide
  const marked = useRef(false)
  const markSeen = () => {
    if (marked.current) return
    marked.current = true
    // Not worth a message: the home page just offers it once more
    markGuidesSeen({ data: [id] }).catch(() => {
      marked.current = false
    })
  }
  const markOnceWatched = (e: SyntheticEvent<HTMLVideoElement>) => {
    const { currentTime, duration } = e.currentTarget
    if (isWatched(currentTime, duration)) markSeen()
  }
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid scroll-mt-20 gap-2"
    >
      <h2 id={`${id}-title`} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="text-muted-foreground">
        {summary} ({playingTime(seconds)} min)
      </p>
      <video
        className="aspect-video w-full rounded-xl border bg-muted"
        aria-label={title}
        src={guideFile(id, "mp4")}
        poster={guideFile(id, "jpg")}
        controls
        playsInline
        preload="none"
        onTimeUpdate={markOnceWatched}
        onEnded={markSeen}
      >
        <track
          kind="captions"
          src={guideFile(id, "vtt")}
          srcLang="de"
          label="Deutsch"
        />
      </video>
    </section>
  )
}
