import { createFileRoute, redirect } from "@tanstack/react-router"

/** Replacing the photo moved onto the edit page (UX-080); old links lead there */
export const Route = createFileRoute("/locations_/$locationId/image")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/locations/$locationId/edit",
      params,
      search: { photo: true },
    })
  },
})
