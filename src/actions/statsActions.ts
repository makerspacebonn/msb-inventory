import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { Item } from "@/src/app/types"
import {
  type ActivityStats,
  firstDay,
  lastDays,
  parsePeriod,
  parseViewPeriod,
  summarizeActivity,
  viewPeriodStart,
} from "@/src/lib/activityStats"
import { withoutLocation } from "@/src/lib/hiddenLocations"
import { input } from "@/src/lib/input"
import { currentVisitor } from "@/src/lib/visitor"
import {
  authMiddleware,
  locationAccessMiddleware,
} from "@/src/middleware/authMiddleware"
import {
  recordSearch,
  StatsRepository,
} from "@/src/repositories/StatsRepository"

/**
 * Searches, item views and changes per day over the last 7, 30 or 90 days, for
 * everyone. Who changed what is only for logged-in users, like the
 * changelog it comes from: visitors get no per-person rows at all
 */
export const fetchActivityStats = createServerFn()
  .middleware([authMiddleware])
  .validator(input(z.number().transform(parsePeriod)))
  .handler(async ({ data: period, context }): Promise<ActivityStats> => {
    const days = lastDays(period)
    const since = firstDay(days)
    const stats = new StatsRepository()
    const [searches, views, changes, perUser] = await Promise.all([
      stats.searchesSince(since),
      stats.viewsSince(since),
      stats.changesSince(since),
      context.isLoggedIn ? stats.changesPerUserSince(since) : null,
    ])
    return summarizeActivity(days, { searches, views, changes, perUser })
  })

export type MostViewedItem = { item: Item; views: number }

/** The front page shows this many, the page of its own up to MOST_VIEWED_LIST */
const MOST_VIEWED_PREVIEW = 10
const MOST_VIEWED_LIST = 50

/** The items viewed most in a period, either a preview or the full list */
export const fetchMostViewedItems = createServerFn()
  .middleware([locationAccessMiddleware])
  .validator(
    input(
      z
        .object({
          period: z.unknown().optional(),
          preview: z.boolean().optional(),
        })
        .transform(({ period, preview }) => ({
          period: parseViewPeriod(period),
          preview: preview === true,
        })),
    ),
  )
  .handler(async ({ data, context }): Promise<MostViewedItem[]> => {
    const viewed = await new StatsRepository().mostViewedSince(
      viewPeriodStart(data.period),
      data.preview ? MOST_VIEWED_PREVIEW : MOST_VIEWED_LIST,
    )
    return context.seesLocations
      ? viewed
      : viewed.map(({ item, views }) => ({
          item: withoutLocation(item),
          views,
        }))
  })

/**
 * Counts one search that a person started: submitting the header search or
 * clicking an item's tag. Opening a results page doesn't count, as crawlers,
 * reloading and going back open them too (STATS-001)
 */
export const countSearch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const visitor = await currentVisitor(context.userId)
    if (visitor) await recordSearch(visitor)
  })
