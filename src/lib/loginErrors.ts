// better-auth's codes, sent back after a failed Kanidm login. Shown by code
// only: the parameter is in the address and anyone can put text there
export const LOGIN_ERRORS: Record<string, string> = {
  // SEC-011: another Kanidm identity is linked to the account with this email
  unable_to_link_account:
    "Dein Kanidm-Zugang gehört nicht zu dem Konto mit deiner E-Mail-Adresse. Bitte wende dich an einen Admin.",
}
/** Also for better-auth's own errors: their texts are English and technical */
export const LOGIN_FAILED =
  "Die Anmeldung mit Kanidm hat nicht geklappt. Bitte versuch es noch einmal."
