import { Button } from "@components/ui/button"
import { Link } from "@tanstack/react-router"
import { ListChecksIcon } from "lucide-react"
import { useLendingList } from "@/src/hooks/useLendingList"
import { lendingListParam } from "@/src/lib/lendingList"

/**
 * The items collected on this device to lend together (LEND-006), on the
 * lending pages; nothing when none are
 */
export function CollectedToLend() {
  const { ids } = useLendingList()
  if (ids.length === 0) return null
  return (
    <section
      aria-labelledby="collected-to-lend"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3"
    >
      <h2
        id="collected-to-lend"
        className="flex items-center gap-2 font-semibold"
      >
        <ListChecksIcon className="size-5" aria-hidden="true" />
        Ausleihliste: {ids.length} {ids.length === 1 ? "Item" : "Items"}
      </h2>
      <Button asChild className="h-11">
        <Link to="/lend" search={{ items: lendingListParam(ids) }}>
          Zusammen ausleihen
        </Link>
      </Button>
    </section>
  )
}
