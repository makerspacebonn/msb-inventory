import type { Item } from "@server/app/types"
import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { requireLendingAdmin } from "@/src/lib/access"
import { AppError, notFound } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import {
  blockedText,
  checkDue,
  checkLending,
  type LendingCandidate,
  TAKEN,
  together,
} from "@/src/lib/lending"
import { log } from "@/src/lib/log"
import {
  authGuardMiddleware,
  lendingAdminGuardMiddleware,
} from "@/src/middleware/authMiddleware"
import { ItemRepository } from "@/src/repositories/ItemRepository"
import {
  type DueChange,
  LendingRepository,
  type LendTo,
} from "@/src/repositories/LendingRepository"

// Borrowing and returning items (LEND-001)

/** Members change their own lendings; lending admins anyone's (null) */
const whoseLendings = (context: {
  userId: string
  canManageLendings: boolean
}): string | null => (context.canManageLendings ? null : context.userId)

// A datetime-local value, meant in Bonn
const momentSchema = z.string().max(20)

/** The lendings recorded together (LEND-006) */
const togetherSchema = z.object({ together: z.uuid() })

/**
 * Shows the change in the Discord channel, if there is one (LEND-012),
 * without waiting: a failed post never holds up or undoes the lending
 */
async function postToDiscord(): Promise<void> {
  try {
    const { kickDiscordSync } = await import("@/src/lib/discordSync")
    kickDiscordSync()
  } catch (error) {
    log.error("Posting lendings to Discord failed", { error })
  }
}

const ENDED = "Diese Ausleihe ist schon beendet."
const ALL_ENDED = "Diese Ausleihen sind schon beendet."
const CALLED_OFF = "Diese Ankündigung gibt es nicht mehr."

/**
 * Taken in the wanted time: for one item that's clear, for several it
 * names which (LEND-006)
 */
function takenError(names: string[], several: boolean): AppError {
  return new AppError("CONFLICT", several ? blockedText(names) : TAKEN)
}

const lendingFields = {
  // No start: now
  start: momentSchema.nullable(),
  due: momentSchema,
  // The borrower confirms the end
  promised: z.literal(true),
  // For an external party, recorded by a lending admin (LEND-005)
  external: z
    .object({
      name: z.string().trim().min(1).max(200),
      contact: z.string().trim().min(1).max(200),
    })
    .nullable()
    .default(null),
  // What several are for, e.g. "Sommerfest" (LEND-010); empty: none
  title: z
    .string()
    .trim()
    .max(100)
    .nullable()
    .default(null)
    .transform((title) => title || null),
}

type LendingRequest = {
  itemIds: number[]
  start: string | null
  due: string
  external: { name: string; contact: string } | null
  title: string | null
}

type Lender = {
  userId: string
  isLoggedIn: boolean
  canManageLendings: boolean
}

/**
 * Lends items together, all or none (LEND-006): each may be lent (LEND-002),
 * the time fits the shortest maximum period of them and is free for all
 */
async function lendTogether(
  { itemIds, start, due, external, title }: LendingRequest,
  context: Lender,
): Promise<void> {
  if (external) requireLendingAdmin(context)
  const items = await loadLendableItems(itemIds)
  const now = new Date()
  const { startAt, dueAt } = checkedPeriod(items, { start, due }, now)
  const result = await new LendingRepository().lend(
    {
      itemIds,
      borrower: lendTo(external, context.userId),
      startAt,
      dueAt,
      title,
    },
    now,
  )
  if (!result.ok) {
    throw takenError(namesOf(items, result.taken), itemIds.length > 1)
  }
  await postToDiscord()
}

/** All the wanted items, each one that may leave the space (LEND-002) */
async function loadLendableItems(itemIds: number[]): Promise<Item[]> {
  const items = await new ItemRepository().findByIds(itemIds)
  if (items.length !== new Set(itemIds).size) {
    throw notFound("Item")
  }
  const staying = items.filter(({ lendable }) => !lendable)
  if (staying.length > 0) {
    const names = staying.map(({ name }) => name).join(", ")
    throw new AppError("FORBIDDEN", `Bleibt im Space: ${names}.`)
  }
  return items
}

/** The wanted time, within the shortest maximum period of the items */
function checkedPeriod(
  items: Item[],
  wanted: { start: string | null; due: string },
  now: Date,
): { startAt: Date; dueAt: Date } {
  const { maxLendingDays } = together(
    items.map((item) => ({ ...item, bookings: [] })),
  )
  const check = checkLending(wanted, now, maxLendingDays)
  if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
  return check
}

/** The names of the items that are taken */
function namesOf(items: Item[], taken: number[]): string[] {
  return items.filter(({ id }) => taken.includes(id)).map(({ name }) => name)
}

/** Who borrows: the member, or an external party they record (LEND-005) */
function lendTo(external: LendingRequest["external"], userId: string): LendTo {
  return external
    ? { kind: "external", ...external, recordedBy: userId }
    : { kind: "member", userId }
}

/**
 * Records that the user borrows an item, now or from a start still to come
 * (LEND-004), until the end they entered
 */
export const lendItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemId: idSchema, ...lendingFields })))
  .handler(({ data: { itemId, ...wanted }, context }) =>
    lendTogether({ itemIds: [itemId], ...wanted }, context),
  )

/** Lends several items together, e.g. a set or for an event (LEND-006) */
export const lendItems = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        itemIds: z.array(idSchema).min(1).max(100),
        ...lendingFields,
      }),
    ),
  )
  .handler(({ data, context }) => lendTogether(data, context))

/** Items to lend together, with what they allow and when they're taken */
export const fetchLendingCandidates = createServerFn()
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemIds: z.array(idSchema).max(100) })))
  .handler(async ({ data: { itemIds } }) => {
    const items = await new ItemRepository().findByIds(itemIds)
    const bookings = await new LendingRepository().bookingsFor(
      items.map(({ id }) => id),
    )
    return items.map(
      (item): LendingCandidate & { imagePath: string | null } => ({
        id: item.id,
        name: item.name,
        imagePath: item.imagePath,
        lendable: item.lendable,
        maxLendingDays: item.maxLendingDays,
        bookings: bookings.get(item.id) ?? [],
      }),
    )
  })

/**
 * Calls off an announced lending before it starts: one's own, or any for
 * a lending admin (LEND-004)
 */
export const cancelLending = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ lendingId: idSchema })))
  .handler(async ({ data: { lendingId }, context }) => {
    const gone = await new LendingRepository().cancel(
      lendingId,
      whoseLendings(context),
      new Date(),
    )
    if (!gone) {
      throw new AppError("NOT_FOUND", CALLED_OFF)
    }
  })

/** Ends the user's lending of an item */
export const returnItem = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ itemId: idSchema })))
  .handler(async ({ data: { itemId }, context }) => {
    const ended = await new LendingRepository().giveBack(
      itemId,
      context.userId,
      new Date(),
    )
    if (!ended) {
      throw new AppError("NOT_FOUND", "Du hast dieses Item nicht ausgeliehen.")
    }
    await postToDiscord()
  })

const scannedSchema = z.object({
  itemIds: z.array(idSchema).min(1).max(100),
})

/** Ends the lendings of scanned items: one borrower's, or anyone's (null) */
async function endScanned(
  itemIds: number[],
  userId: string | null,
  none: string,
): Promise<{ ended: number }> {
  const ended = await new LendingRepository().giveBackItems(
    itemIds,
    userId,
    new Date(),
  )
  if (ended === 0) throw new AppError("NOT_FOUND", none)
  await postToDiscord()
  return { ended }
}

/**
 * Gives back several of the user's items at once, scanned one after the
 * other (LEND-011); only their own lendings end
 */
export const returnItems = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(scannedSchema))
  .handler(({ data: { itemIds }, context }) =>
    endScanned(
      itemIds,
      context.userId,
      "Du hast diese Items nicht ausgeliehen.",
    ),
  )

/**
 * A lending admin takes back several items at once, scanned one after the
 * other, whoever had them (LEND-011)
 */
export const takeBackItems = createServerFn({ method: "POST" })
  .middleware([lendingAdminGuardMiddleware])
  .validator(input(scannedSchema))
  .handler(({ data: { itemIds } }) =>
    endScanned(itemIds, null, "Diese Items sind nicht ausgeliehen."),
  )

/** What the user has borrowed and not brought back */
export const fetchMyLendings = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async ({ context }) =>
    new LendingRepository().openForUser(context.userId),
  )

/** Every open lending, with who has it, for lending admins (LEND-003) */
export const fetchAllLendings = createServerFn()
  .middleware([lendingAdminGuardMiddleware])
  .handler(() => new LendingRepository().allOpen())

/**
 * Moves the end of a lending, also beyond the item's maximum period: the
 * exception a lending admin can make (LEND-003)
 */
export const changeLendingDue = createServerFn({ method: "POST" })
  .middleware([lendingAdminGuardMiddleware])
  .validator(input(z.object({ lendingId: idSchema, due: momentSchema })))
  .handler(async ({ data: { lendingId, due } }) => {
    const now = new Date()
    const dueAt = checkedDue(due, now)
    const change = await new LendingRepository().changeDue(
      lendingId,
      dueAt,
      now,
    )
    await failUnlessChanged(change, { gone: ENDED, several: false })
    await postToDiscord()
  })

/** Moves the end of everything lent together, all or none (LEND-009) */
export const changeTogetherDue = createServerFn({ method: "POST" })
  .middleware([lendingAdminGuardMiddleware])
  .validator(input(togetherSchema.extend({ due: momentSchema })))
  .handler(async ({ data: { together, due } }) => {
    const now = new Date()
    const dueAt = checkedDue(due, now)
    const change = await new LendingRepository().changeDueTogether(
      together,
      dueAt,
      now,
    )
    await failUnlessChanged(change, { gone: ALL_ENDED, several: true })
    await postToDiscord()
  })

/** The new end a lending admin chose, with no upper limit */
function checkedDue(due: string, now: Date): Date {
  const check = checkDue(due, now, null)
  if (!check.ok) throw new AppError("INVALID_INPUT", check.error)
  return check.dueAt
}

/** Says why an end didn't move: ended meanwhile, or taken */
async function failUnlessChanged(
  change: DueChange,
  { gone, several }: { gone: string; several: boolean },
): Promise<void> {
  switch (change.kind) {
    case "changed":
      return
    case "gone":
      throw new AppError("NOT_FOUND", gone)
    case "taken": {
      const items = await new ItemRepository().findByIds(change.itemIds)
      throw takenError(
        items.map(({ name }) => name),
        several,
      )
    }
    default:
      change satisfies never
  }
}

/**
 * A lending admin takes an item back, whoever had it: an external party
 * can't do that themselves (LEND-005)
 */
export const endLending = createServerFn({ method: "POST" })
  .middleware([lendingAdminGuardMiddleware])
  .validator(input(z.object({ lendingId: idSchema })))
  .handler(async ({ data: { lendingId } }) => {
    if (!(await new LendingRepository().end(lendingId, new Date()))) {
      throw new AppError("NOT_FOUND", ENDED)
    }
    await postToDiscord()
  })

/**
 * Gives back everything lent together in one step (LEND-008): one's own, or
 * any group for a lending admin, who takes it back e.g. from an external party
 */
export const returnTogether = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(togetherSchema))
  .handler(async ({ data: { together }, context }) => {
    const ended = await new LendingRepository().giveBackTogether(
      together,
      whoseLendings(context),
      new Date(),
    )
    if (ended === 0) {
      throw new AppError("NOT_FOUND", ALL_ENDED)
    }
    await postToDiscord()
  })

/** Calls off everything announced together in one step (LEND-008) */
export const cancelTogether = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(togetherSchema))
  .handler(async ({ data: { together }, context }) => {
    const gone = await new LendingRepository().cancelTogether(
      together,
      whoseLendings(context),
      new Date(),
    )
    if (gone === 0) {
      throw new AppError("NOT_FOUND", CALLED_OFF)
    }
  })
