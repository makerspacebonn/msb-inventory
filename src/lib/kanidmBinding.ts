/**
 * SEC-011: whether a Kanidm identity may be linked to an app account.
 *
 * better-auth finds a login by its Kanidm identity (`sub`) first. Only an
 * identity it doesn't know yet is matched by email, and then linked to the
 * account with that email. That fallback is allowed only while the account has
 * no Kanidm link at all (members from before Kanidm). An account already linked
 * to another Kanidm identity is not taken over by a second one with the same
 * email: an admin removes the old link first (user page).
 */
export function mayLinkKanidm(
  identity: string,
  linkedIdentities: readonly string[],
): boolean {
  return linkedIdentities.every((linked) => linked === identity)
}
