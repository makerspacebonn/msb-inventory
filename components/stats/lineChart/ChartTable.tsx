import { formatLongDay } from "@/src/lib/formatMoment"
import { type ChartSeries, formatCount, valueAt } from "./chartGeometry"

type ChartTableProps = {
  title: string
  days: string[]
  series: ChartSeries[]
}

/** Every value without hovering, newest day first, folded away */
export function ChartTable({ title, days, series }: ChartTableProps) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 text-muted-foreground">
        Als Tabelle anzeigen
      </summary>
      <div className="mt-2 max-h-72 overflow-auto">
        <table className="w-full text-left tabular-nums">
          <caption className="sr-only">{title}</caption>
          <thead className="sticky top-0 bg-background">
            <tr>
              <th scope="col" className="py-1 pr-4 font-medium">
                Tag
              </th>
              {series.map((s) => (
                <th
                  key={s.key}
                  scope="col"
                  className="py-1 pr-4 text-right font-medium"
                >
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((day) => {
              const i = days.indexOf(day)
              return (
                <tr key={day} className="border-t">
                  <th scope="row" className="py-1 pr-4 font-normal">
                    {formatLongDay(day)}
                  </th>
                  {series.map((s) => (
                    <td key={s.key} className="py-1 pr-4 text-right">
                      {formatCount(valueAt(s, i))}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}
