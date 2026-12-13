import { ItemActionBar, VisitorBar } from "@components/item/ItemActionBar"
import { ItemDetail } from "@components/item/ItemDetail"
import { LabelSheetToggle } from "@components/labels/LabelSheetButtons"
import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useEffect } from "react"
import {
  countItemView,
  deleteItem,
  fetchItemWithLocation,
  removeItemLocation,
} from "@/src/actions/itemActions"
import { useAuth } from "@/src/context/AuthContext"
import { itemMeta } from "@/src/lib/itemMeta"
import { pageTitle } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"

export const Route = createFileRoute("/i/$itemId")({
  component: RouteComponent,
  loader: async ({ params }) => {
    const itemId = parseInt(params.itemId, 10)
    return fetchItemWithLocation({ data: { itemId } })
  },
  head: ({ loaderData }) => ({
    meta: loaderData?.item
      ? itemMeta(loaderData.item, loaderData.baseUrl)
      : [{ title: pageTitle("Item") }],
  }),
})

function RouteComponent() {
  const { item, baseUrl, groups, lendings } = Route.useLoaderData()
  const _router = useRouter()
  const navigate = useNavigate()
  const { isLoggedIn } = useAuth()

  // A view counts once a browser shows the page, not when it's loaded
  const itemId = item?.id
  useEffect(() => {
    if (itemId) void countItemView({ data: { itemId } })
  }, [itemId])

  const { save } = useSaveAndReload()
  const handleDeleteLocation = async () => {
    if (!item) return false
    return save(
      () => removeItemLocation({ data: item.id }),
      "Ort entfernt",
      "Der Ort konnte nicht entfernt werden.",
    )
  }

  const handleDelete = async () => {
    if (!item) return false
    try {
      await deleteItem({ data: item.id })
    } catch (error) {
      showError(error, "Das Item konnte nicht gelöscht werden.")
      return false
    }
    await navigate({ to: "/items" })
    return true
  }

  if (!item) {
    return (
      <div className="max-w-128 mx-auto p-4 text-center">
        <h1 className="text-2xl font-bold mb-2">Item nicht gefunden</h1>
        <p className="text-muted-foreground mb-4">
          Dieses Item gibt es nicht oder es wurde gelöscht.
        </p>
        <Button asChild variant="outline">
          <Link to="/items">Zu allen Items</Link>
        </Button>
      </div>
    )
  }

  return (
    // The layout pads the page already. At least as tall as the screen and
    // reaching into the bottom padding, so the action bar is at its bottom
    <div className="mx-auto -mb-4 flex min-h-[calc(100dvh-var(--app-bar-height)-1rem)] max-w-128 flex-col">
      {isLoggedIn && (
        // Only shows while collecting labels for a sheet
        <div className="mb-2 flex justify-end empty:hidden">
          <LabelSheetToggle kind="item" id={item.id} name={item.name} />
        </div>
      )}
      <ItemDetail
        item={item}
        groups={groups}
        lendings={lendings}
        canEdit={isLoggedIn}
      />
      <div className="h-6 shrink-0" />
      {isLoggedIn ? (
        <ItemActionBar
          item={item}
          baseUrl={baseUrl}
          groupIds={groups.map(({ id }) => id)}
          lendings={lendings}
          sets={groups
            .filter(({ kind }) => kind === "set")
            .map(({ id, name, members }) => ({
              id,
              name,
              itemIds: members.map((member) => member.id),
            }))}
          onDelete={handleDelete}
          onDeleteLocation={handleDeleteLocation}
        />
      ) : (
        <VisitorBar />
      )}
    </div>
  )
}
