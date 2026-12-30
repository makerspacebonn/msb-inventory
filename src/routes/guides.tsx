import { GuideVideo } from "@components/guides/GuideVideo"
import { createFileRoute } from "@tanstack/react-router"
import { GUIDES } from "@/src/lib/guides"
import { titleHead } from "@/src/lib/pageTitle"

// The how-to videos, for everyone (UX-085)
export const Route = createFileRoute("/guides")({
  head: () => titleHead("Anleitungen"),
  component: GuidesPage,
})

function GuidesPage() {
  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Anleitungen</h1>
        <p className="text-muted-foreground">
          Kurze Videos, die das Inventar auf dem Handy zeigen.
        </p>
      </div>
      {GUIDES.map((guide) => (
        <GuideVideo key={guide.id} guide={guide} />
      ))}
    </div>
  )
}
