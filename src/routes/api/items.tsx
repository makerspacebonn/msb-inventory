import { createFileRoute } from "@tanstack/react-router"
import { json } from "@tanstack/react-start"
import { ItemRepository } from "@/src/repositories/ItemRepository"

export const Route = createFileRoute("/api/items")({
  server: {
    handlers: {
      GET: async () => json(await new ItemRepository().findLatest()),
    },
  },
})
