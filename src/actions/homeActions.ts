import { createServerFn } from "@tanstack/react-start"
import { lendingCounts } from "@/src/lib/homePage"
import {
  authGuardMiddleware,
  authMiddleware,
  lendingAdminGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import { HomeRepository } from "@/src/repositories/HomeRepository"

// What the home page shows (UX-058)

const ATTENTION_SHOWN = 3
const NEWEST_SHOWN = 6
const HELP_SHOWN = 3

/**
 * Items reported missing, which everyone may help find, and for members the
 * used-up ones nobody has ordered yet (STOCK-002)
 */
export const fetchAttention = createServerFn()
  .middleware([authMiddleware])
  .handler(({ context }) =>
    new HomeRepository().attention(ATTENTION_SHOWN, context.isLoggedIn),
  )

/** The items added last */
export const fetchNewestItems = createServerFn().handler(() =>
  new HomeRepository().newest(NEWEST_SHOWN),
)

/** Small jobs for logged-in members: items without a photo or location */
export const fetchHelpWanted = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(() => new HomeRepository().helpWanted(HELP_SHOWN))

/** Overdue lendings and those due today, as counts only */
export const fetchLendingCounts = createServerFn()
  .middleware([lendingAdminGuardMiddleware])
  .handler(async () =>
    lendingCounts(await new HomeRepository().openLendingTimes(), new Date()),
  )
