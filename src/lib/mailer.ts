import nodemailer from "nodemailer"
import type { Mailer } from "./reminderJob"

const TIMEOUT_MS = 15_000

/**
 * Sends email over SMTP (LEND-007). `url` like smtps://user:password@host:465;
 * `from` is the sender shown, e.g. "Makerspace Inventar <inventar@…>"
 */
export function smtpMailer(url: string, from: string): Mailer {
  const address = new URL(url)
  const secure = address.protocol === "smtps:"
  const transport = nodemailer.createTransport({
    host: address.hostname,
    port: Number(address.port) || (secure ? 465 : 587),
    secure,
    auth: address.username
      ? {
          user: decodeURIComponent(address.username),
          pass: decodeURIComponent(address.password),
        }
      : undefined,
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  })
  return {
    async send({ to, subject, text }) {
      await transport.sendMail({ from, to, subject, text })
    },
  }
}
