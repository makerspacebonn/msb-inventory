import { ItemPictures } from "@components/ItemPictures"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { imageUrl } from "@/src/lib/imageUrls"
import { picturePaths } from "@/src/lib/itemPictures"
import { categorySearchTerm } from "@/src/lib/searchQuery"

/** Name, what it is, and a small photo that opens all photos (UX-044) */
export function ItemHeader({ item }: { item: Item }) {
  const facts = [item.manufacturer, item.model].filter(Boolean).join(" · ")
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl leading-tight font-bold wrap-anywhere">
          {item.name}
        </h1>
        {(facts || item.category) && (
          <p className="mt-1 text-sm text-muted-foreground wrap-anywhere">
            {facts}
            {facts && item.category && " · "}
            {item.category && (
              <Link
                to="/items"
                search={{ q: categorySearchTerm(item.category) }}
                className="text-brand-text hover:underline"
              >
                {item.category}
              </Link>
            )}
          </p>
        )}
      </div>
      <ItemPhotos item={item} />
    </div>
  )
}

function ItemPhotos({ item }: { item: Item }) {
  const paths = picturePaths(item)
  if (paths.length === 0) return null
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={
            paths.length === 1
              ? "Foto ansehen"
              : `${paths.length} Fotos ansehen`
          }
          className="relative size-22 shrink-0 overflow-hidden rounded-xl border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <img
            src={imageUrl("items", paths[0], "s")}
            alt={item.name}
            width={88}
            height={88}
            fetchPriority="high"
            className="size-full object-cover"
          />
          {paths.length > 1 && (
            <span
              className="absolute right-1 bottom-1 rounded-full bg-black/70 px-1.5 text-sm text-white"
              aria-hidden="true"
            >
              {paths.length}
            </span>
          )}
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{item.name}</DialogTitle>
          <DialogDescription className="sr-only">
            Fotos des Items
          </DialogDescription>
        </DialogHeader>
        <ItemPictures item={item} />
      </DialogContent>
    </Dialog>
  )
}
