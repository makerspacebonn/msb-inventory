import type { ItemLink } from "@server/app/types"
import {
  BookOpenIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GlobeIcon,
  LinkIcon,
  PlayCircleIcon,
  ShoppingCartIcon,
} from "lucide-react"
import {
  LINK_KIND_LABEL,
  type LinkKind,
  linkHost,
  linkKind,
  linkLabel,
} from "@/src/lib/itemLinks"

const KIND_ICON: Record<LinkKind, typeof LinkIcon> = {
  manual: BookOpenIcon,
  product: GlobeIcon,
  datasheet: FileTextIcon,
  video: PlayCircleIcon,
  shop: ShoppingCartIcon,
  other: LinkIcon,
}

/**
 * The item's links (UX-059), each saying what kind it is and where it
 * leads, so the manual is found at the machine without guessing
 */
export function ItemLinks({ links }: { links: ItemLink[] }) {
  if (links.length === 0) return null
  return (
    <section aria-labelledby="item-links" className="grid gap-2">
      <h2 id="item-links" className="text-lg font-semibold">
        Links
      </h2>
      <ul className="divide-y rounded-xl border bg-card">
        {links.map((link) => (
          <li key={link.url}>
            <LinkRow link={link} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function LinkRow({ link }: { link: ItemLink }) {
  const kind = linkKind(link)
  const Icon = KIND_ICON[kind]
  const label = linkLabel(link)
  const where = [
    label === LINK_KIND_LABEL[kind] ? null : LINK_KIND_LABEL[kind],
    linkHost(link.url) ?? link.url,
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-muted focus-visible:bg-muted"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-surface text-brand-text">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold wrap-anywhere group-hover:underline">
          {label}
        </span>
        <span className="truncate text-sm text-muted-foreground">{where}</span>
      </span>
      <ExternalLinkIcon
        className="size-4 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <span className="sr-only">(öffnet in neuem Tab)</span>
    </a>
  )
}
