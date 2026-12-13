import { createServerFn } from "@tanstack/react-start"
import { PropertiesRepository } from "@/src/repositories/PropertiesRepository"

/** The property names in use with their values, to suggest (UX-057) */
export const fetchPropertyUsage = createServerFn().handler(async () =>
  new PropertiesRepository().findUsage(),
)
