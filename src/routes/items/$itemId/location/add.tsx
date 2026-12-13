import { ItemLocationPicker } from "@components/location/ItemLocationPicker"
import {
  createFileRoute,
  useLocation,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { toast } from "sonner"
import { fetchItem, setItemLocation } from "@/src/actions/itemActions"
import { fetchLocationView } from "@/src/actions/locationActions"
import { requireLogin } from "@/src/lib/access"
import { imageUrl } from "@/src/lib/imageUrls"
import { showError } from "@/src/lib/showError"

type LocationPickerSearch = {
  at?: number // location currently shown in the picker
  list?: string // search of the item list to return to, else the item's page
}

export const Route = createFileRoute("/items/$itemId/location/add")({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): LocationPickerSearch => {
    return {
      at: search.at ? Number(search.at) : undefined,
      list:
        typeof search.list === "string" && search.list !== ""
          ? search.list
          : undefined,
    }
  },
  beforeLoad: ({ context }) => requireLogin(context),
  loaderDeps: ({ search: { at } }) => ({ at }),
  loader: async ({ params, deps: { at } }) => {
    const item = await fetchItem({ data: parseInt(params.itemId, 10) })
    // Without an explicit position, start at the item's current location
    const view = await fetchLocationView({
      data: at ?? item?.locationId ?? undefined,
    })
    return { item, itemId: params.itemId, at, view }
  },
})

/** Changes the location of an existing item; the browsing is in the URL */
function RouteComponent() {
  const { item, itemId, at, view } = Route.useLoaderData()
  const { list } = Route.useSearch()
  // The router's location changes with the tap, the loaded data only once
  // it has arrived; in between, the picker still shows the location before
  const isOpening = useLocation({
    select: ({ pathname, search }) =>
      pathname === `/items/${itemId}/location/add` && search.at !== at,
  })
  const router = useRouter()
  const navigate = useNavigate()
  const goBack = () =>
    list
      ? navigate({ to: "/items", search: { q: list } })
      : navigate({ to: "/i/$itemId", params: { itemId } })

  return (
    <ItemLocationPicker
      view={view}
      item={{
        id: item?.id,
        name: item?.name ?? "",
        imageSrc: item?.imagePath
          ? imageUrl("items", item.imagePath)
          : undefined,
      }}
      isOpening={isOpening}
      onNavigate={(locationId) =>
        navigate({
          to: "/items/$itemId/location/add",
          params: { itemId },
          search: { at: locationId, list },
        })
      }
      onChoose={async (location, marker) => {
        try {
          await setItemLocation({
            data: {
              itemId: parseInt(itemId, 10),
              locationId: location.id,
              parentLocationMarker: marker
                ? { id: 1, x: marker.x, y: marker.y }
                : null,
            },
          })
        } catch (error) {
          showError(error, "Der Ort konnte nicht gespeichert werden.")
          return
        }
        if (list) {
          // Load the list anew: the item may no longer belong in it
          router.clearCache()
          toast.success(`"${item?.name}" liegt jetzt in "${location.name}"`)
        }
        await goBack()
      }}
      onCancel={goBack}
    />
  )
}
