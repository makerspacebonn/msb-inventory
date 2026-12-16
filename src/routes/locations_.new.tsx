import { LocationEditor } from "@components/location/edit/LocationEditor"
import { createFileRoute } from "@tanstack/react-router"
import z from "zod/v4"
import { fetchLocationView } from "@/src/actions/locationActions"
import { requireLogin } from "@/src/lib/access"
import { pageTitle } from "@/src/lib/pageTitle"

/** Creating a place, on the same page as editing one (UX-080) */
export const Route = createFileRoute("/locations_/new")({
  component: RouteComponent,
  validateSearch: z.object({
    /** The place it goes into; none for the top level */
    in: z.number().int().positive().optional(),
    step: z.number().int().positive().optional(),
  }),
  beforeLoad: ({ context }) => requireLogin(context),
  loaderDeps: ({ search }) => ({ in: search.in }),
  loader: async ({ deps }) => {
    if (deps.in === undefined) return { parentPath: [] }
    const view = await fetchLocationView({ data: deps.in })
    return { parentPath: view.currentLocation ? view.locationPath : [] }
  },
  head: () => ({ meta: [{ title: pageTitle("Neuer Ort") }] }),
})

function RouteComponent() {
  const { parentPath } = Route.useLoaderData()
  return (
    <LocationEditor
      key={parentPath.at(-1)?.id ?? "top"}
      subject={{ kind: "create", parentPath }}
    />
  )
}
