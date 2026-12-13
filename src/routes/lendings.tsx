import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ImageIcon, Undo2Icon } from "lucide-react"
import { fetchMyLendings, returnItem } from "@/src/actions/lendingActions"
import { requireLogin } from "@/src/lib/access"
import { formatMoment } from "@/src/lib/formatMoment"
import { imageUrl } from "@/src/lib/imageUrls"
import { isOverdue } from "@/src/lib/lending"
import type { MyLending } from "@/src/repositories/LendingRepository"

// What the user has borrowed and not brought back yet (LEND-001)
export const Route = createFileRoute("/lendings")({
  component: MyLendingsPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchMyLendings(),
  head: () => ({ meta: [{ title: "Meine Ausleihen | MSB Inventar" }] }),
})

function MyLendingsPage() {
  const lendings = Route.useLoaderData()
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Meine Ausleihen</h1>
      {lendings.length === 0 ? (
        <p className="text-muted-foreground">
          Du hast gerade nichts ausgeliehen. Ausleihen kannst du auf der Seite
          eines Items, unter „Mehr“.
        </p>
      ) : (
        <ul className="grid gap-2">
          {lendings.map((lending) => (
            <li key={lending.id}>
              <LendingRow lending={lending} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function LendingRow({ lending: { item, dueAt } }: { lending: MyLending }) {
  const { saving, save } = useSaveAndReload()
  const overdue = isOverdue({ dueAt }, new Date())
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card pr-2">
      <Link
        to="/i/$itemId"
        params={{ itemId: item.id.toString() }}
        className="flex min-w-0 flex-1 items-center gap-3 p-2 hover:underline"
      >
        {item.imagePath ? (
          <img
            src={imageUrl("items", item.imagePath, "s")}
            alt=""
            loading="lazy"
            className="size-16 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span
            className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <ImageIcon className="size-6" />
          </span>
        )}
        <span className="grid min-w-0">
          <span className="font-semibold wrap-anywhere">{item.name}</span>
          <span
            className={`text-sm ${overdue ? "font-medium text-warning" : "text-muted-foreground"}`}
          >
            {overdue ? "Sollte seit " : "Zurück bis "}
            {formatMoment(dueAt)} Uhr{overdue ? " zurück sein" : ""}
          </span>
        </span>
      </Link>
      <Button
        variant="outline"
        className="h-11 min-w-11 shrink-0"
        disabled={saving}
        aria-label={`${item.name} zurückgeben`}
        onClick={() =>
          save(
            () => returnItem({ data: { itemId: item.id } }),
            "Danke, zurückgegeben",
          )
        }
      >
        <Undo2Icon />
        <span className="max-sm:sr-only">Zurückgeben</span>
      </Button>
    </div>
  )
}
