import type { Item } from "@server/app/types"
import { Loader2 } from "lucide-react"
import { type ReactNode, useEffect, useRef } from "react"
import { ItemCard } from "@/components/ItemCard"

export type InfiniteScrollProps = {
  hasMore: boolean
  isLoading: boolean
  onLoadMore: () => void
}

export function ItemList({
  items,
  infiniteScroll,
  renderAction,
}: {
  items: Item[]
  /** An action below each item, e.g. to assign a location */
  renderAction?: (item: Item) => ReactNode
  infiniteScroll?: InfiniteScrollProps
}) {
  const loadMoreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!infiniteScroll?.hasMore || infiniteScroll.isLoading) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          infiniteScroll.onLoadMore()
        }
      },
      { threshold: 0.1 },
    )

    const currentRef = loadMoreRef.current
    if (currentRef) {
      observer.observe(currentRef)
    }

    return () => {
      if (currentRef) {
        observer.unobserve(currentRef)
      }
    }
  }, [infiniteScroll])

  if (!items?.length) {
    return (
      <p className="text-center text-muted-foreground py-8">
        Keine Items gefunden.
      </p>
    )
  }

  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {items.map((item) => (
          <li key={item.id} className="min-w-0">
            <ItemCard item={item} action={renderAction?.(item)} />
          </li>
        ))}
      </ul>

      {infiniteScroll && (
        <div ref={loadMoreRef} className="flex justify-center py-4">
          {infiniteScroll.isLoading && (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          )}
        </div>
      )}
    </div>
  )
}
