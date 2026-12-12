import { badgeVariants } from "@components/ui/badge"
import { Link } from "@tanstack/react-router"
import { cn } from "@/lib/utils"
import { countSearch } from "@/src/actions/statsActions"
import { tagSearchTerm } from "@/src/lib/searchQuery"

export function Tags(props: { tags: string[] | null }) {
  return (
    <>
      {props.tags && props.tags.length > 0 && (
        <ul aria-label="Schlagworte" className="flex flex-wrap gap-x-2 gap-y-4">
          {props.tags.map((tag) => (
            <li key={tag}>
              <Link
                to="/items"
                search={{ q: tagSearchTerm(tag) }}
                title="Alle Items mit diesem Schlagwort anzeigen"
                // A search a person starts; the results page itself doesn't count
                onClick={() => void countSearch()}
                className={cn(
                  badgeVariants({ variant: "outline" }),
                  "touch-area py-1 text-muted-foreground hover:border-brand hover:bg-brand hover:text-brand-foreground",
                )}
              >
                {tag}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
