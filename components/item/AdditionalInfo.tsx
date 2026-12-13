import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import type { Item } from "@/src/app/types"
import { propertyText } from "@/src/lib/itemProperties"
import { categorySearchTerm, propertySearchTerm } from "@/src/lib/searchQuery"

/** Whether the item has anything for its "Details" */
export const hasAdditionalInfo = (item: Item): boolean =>
  Boolean(
    item.manufacturer ||
      item.model ||
      item.category ||
      item.morestuff ||
      item.properties.length > 0,
  )

/**
 * One "Label: value" line; in a description list (the properties) as term
 * and definition
 */
function InfoRow({
  label,
  inList = false,
  children,
}: {
  label: string
  inList?: boolean
  children: ReactNode
}) {
  const Label = inList ? "dt" : "span"
  const Value = inList ? "dd" : "span"
  return (
    <div className={`flex gap-2 text-sm ${inList ? "items-center" : ""}`}>
      <Label className="text-muted-foreground font-medium">{label}:</Label>
      <Value>{children}</Value>
    </div>
  )
}

/** Properties, manufacturer, model, category and further notes of an item */
export function AdditionalInfo({ item }: { item: Item }) {
  return (
    hasAdditionalInfo(item) && (
      <div className="space-y-2">
        {item.properties.length > 0 && (
          <section aria-label="Eigenschaften">
            <dl>
              {item.properties.map(({ name, value }) => (
                <InfoRow key={name} label={name} inList>
                  <Link
                    to="/items"
                    search={{
                      q: propertySearchTerm(propertyText({ name, value })),
                    }}
                    title={`Alle Items mit ${name}: ${value} anzeigen`}
                    // Rows lie close together: each tall enough to tap
                    className="inline-flex min-h-11 items-center text-brand-text hover:underline"
                  >
                    {value}
                  </Link>
                </InfoRow>
              ))}
            </dl>
          </section>
        )}
        {item.manufacturer && (
          <InfoRow label="Hersteller">{item.manufacturer}</InfoRow>
        )}
        {item.model && <InfoRow label="Modell">{item.model}</InfoRow>}
        {item.category && (
          <InfoRow label="Kategorie">
            <Link
              to="/items"
              search={{ q: categorySearchTerm(item.category) }}
              title="Alle Items dieser Kategorie anzeigen"
              className="touch-area text-brand-text hover:underline"
            >
              {item.category}
            </Link>
          </InfoRow>
        )}
        {item.morestuff && (
          <div className="text-sm">
            <span className="text-muted-foreground font-medium block mb-1">
              Weitere Infos:
            </span>
            <p className="whitespace-pre-wrap">{item.morestuff}</p>
          </div>
        )}
      </div>
    )
  )
}
