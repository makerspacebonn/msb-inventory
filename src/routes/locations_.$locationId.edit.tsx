import { LocationEditor } from "@components/location/edit/LocationEditor"
import { collectMarkers } from "@components/location/LocationMarkers"
import { createFileRoute } from "@tanstack/react-router"
import z from "zod/v4"
import { fetchLocationView } from "@/src/actions/locationActions"
import { requireLogin } from "@/src/lib/access"
import { pageTitle } from "@/src/lib/pageTitle"

export const Route = createFileRoute("/locations_/$locationId/edit")({
  component: RouteComponent,
  validateSearch: z.object({
    /** Steps open on the page (UX-080) */
    step: z.number().int().positive().optional(),
    /** Start with choosing a new photo */
    photo: z.boolean().optional(),
  }),
  beforeLoad: ({ context }) => requireLogin(context),
  loader: async ({ params }) => {
    const view = await fetchLocationView({
      data: parseInt(params.locationId, 10),
    })
    if (!view.currentLocation) throw new Error("Ort nicht gefunden")
    return {
      location: view.currentLocation,
      locationPath: view.locationPath,
      markers: collectMarkers(view.childLocations, view.items),
    }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? pageTitle(`${loaderData.location.name} bearbeiten`)
          : pageTitle("Ort bearbeiten"),
      },
    ],
  }),
})

function RouteComponent() {
  const { location, locationPath, markers } = Route.useLoaderData()
  const { photo } = Route.useSearch()
  return (
    <LocationEditor
      // A new start when another place is edited
      key={location.id}
      subject={{ kind: "edit", location, locationPath, markers }}
      openPhoto={photo}
    />
  )
}
