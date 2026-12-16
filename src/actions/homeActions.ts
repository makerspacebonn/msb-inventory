import { createServerFn } from "@tanstack/react-start"
import { HELP_HIDDEN_COOKIE, lendingCounts } from "@/src/lib/homePage"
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

/**
 * Small jobs for logged-in members: items without a photo or location;
 * none while the member has hidden them on this device
 */
export const fetchHelpWanted = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async () => {
    const { getCookie } = await import("@tanstack/react-start/server")
    if (getCookie(HELP_HIDDEN_COOKIE) === "1") return []
    return new HomeRepository().helpWanted(HELP_SHOWN)
  })

/** How long "Kurz mithelfen" stays hidden on a device: a week */
const HELP_HIDDEN_SECONDS = 7 * 24 * 60 * 60

/** Hides "Kurz mithelfen" on this device for a week */
export const hideHelpWanted = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .handler(async () => {
    const { getRequestProtocol, setCookie } = await import(
      "@tanstack/react-start/server"
    )
    setCookie(HELP_HIDDEN_COOKIE, "1", {
      path: "/",
      maxAge: HELP_HIDDEN_SECONDS,
      sameSite: "lax",
      httpOnly: true,
      secure: getRequestProtocol() === "https",
    })
  })

/** Overdue lendings and those due today, as counts only */
export const fetchLendingCounts = createServerFn()
  .middleware([lendingAdminGuardMiddleware])
  .handler(async () =>
    lendingCounts(await new HomeRepository().openLendingTimes(), new Date()),
  )
