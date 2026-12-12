import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { input } from "@/src/lib/input"
import { MAX_LINE_LENGTH } from "@/src/lib/textLimits"
import { TagsRepository } from "@/src/repositories/TagsRepository"

export const fetchAutocompleteTags = createServerFn()
  .validator(input(z.string().max(MAX_LINE_LENGTH).optional()))
  .handler(async ({ data: search }) => {
    return new TagsRepository().findUniqueTags(search)
  })
