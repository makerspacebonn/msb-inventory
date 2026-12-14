/**
 * Who has a lent item, for lending admins only (LEND-003): a member, or an
 * external party without an account (LEND-005)
 */
export type Borrower =
  | { kind: "member"; name: string | null; email: string | null }
  | { kind: "external"; name: string; contact: string }

/** A lending's borrower from its stored fields */
export function borrowerOf(row: {
  userName: string | null
  userEmail: string | null
  externalName: string | null
  externalContact: string | null
}): Borrower {
  return row.externalName !== null && row.externalContact !== null
    ? { kind: "external", name: row.externalName, contact: row.externalContact }
    : { kind: "member", name: row.userName, email: row.userEmail }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s/()-]{6,}$/

/**
 * A link for how to reach an external party (LEND-005): mail to an
 * address, call a number; null for anything else, shown as text
 */
export function contactHref(contact: string): string | null {
  const text = contact.trim()
  if (EMAIL.test(text)) return `mailto:${text}`
  if (PHONE.test(text)) return `tel:${text.replace(/[^\d+]/g, "")}`
  return null
}

/** Who has it, by name: "Anna (extern)" for an external party (LEND-005) */
export function borrowerName(borrower: Borrower): string {
  switch (borrower.kind) {
    case "external":
      return `${borrower.name} (extern)`
    case "member":
      return borrower.name || "einem Konto ohne Namen"
    default:
      return borrower satisfies never
  }
}

/** Where a borrower reads email, if they gave one (LEND-007) */
export function emailOf(borrower: Borrower): string | null {
  switch (borrower.kind) {
    case "member":
      return borrower.email
    case "external":
      return contactHref(borrower.contact)?.startsWith("mailto:")
        ? borrower.contact.trim()
        : null
    default:
      return borrower satisfies never
  }
}
