import path from "node:path"
import { parseAllowedHosts } from "./linkCheck"
import { DEFAULT_PRODUCT_LOOKUP_URL } from "./productLookup"

type Env = Record<string, string | undefined>

/**
 * The server's settings, typed and read in one place (ARCH-015). They are
 * checked when the server starts (`settings.ts`), so here a required one
 * can't be missing; the database address is read by `db.ts` itself, as
 * scripts and tests load it too
 */
export type ServerConfig = {
  production: boolean
  /** The dev server (`bun dev`), for tools only developers need */
  development: boolean
  /** Without a trailing slash, so paths can be added with "/" */
  baseUrl: string
  /** Folder for images and backups */
  savePath: string
  /** The address better-auth runs at; localhost:3000 in development */
  authUrl: string | null
  /** Login with Kanidm, when it's set up */
  kanidm: {
    url: string
    clientId: string
    clientSecret: string
    /** Members of this Kanidm group are admins in the app */
    adminGroup: string
  } | null
  /** One-click test logins (devLogin.ts), never in production */
  devLogin: boolean
  /** The label printers' broker, when there are printers */
  mqtt: { url: string; username?: string; password?: string } | null
  /** Reminder emails, when email is set up */
  mail: { smtpUrl: string; from: string } | null
  /** Hosts in the local network that links may be checked on */
  linkCheckAllowedHosts: ReadonlySet<string>
  /** Where product barcodes are looked up (UX-050) */
  productLookupUrl: string
}

export function parseServerConfig(env: Env): ServerConfig {
  const read = (name: string) => env[name]?.trim() || undefined
  const required = (name: string) => {
    const value = read(name)
    if (!value) throw new Error(`${name} is missing`)
    return value
  }
  const production = env.NODE_ENV === "production"
  const kanidm = {
    url: read("KANIDM_URL"),
    clientId: read("KANIDM_CLIENT_ID"),
    clientSecret: read("KANIDM_CLIENT_SECRET"),
  }
  const mqttUrl = read("MQTT_BROKER_URL")
  const smtpUrl = read("SMTP_URL")
  const mailFrom = read("MAIL_FROM")
  return {
    production,
    development: env.NODE_ENV === "development",
    baseUrl: required("BASE_URL").replace(/\/+$/, ""),
    savePath: required("SAVE_PATH"),
    authUrl: read("BETTER_AUTH_URL") ?? null,
    kanidm:
      kanidm.url && kanidm.clientId && kanidm.clientSecret
        ? {
            url: kanidm.url,
            clientId: kanidm.clientId,
            clientSecret: kanidm.clientSecret,
            adminGroup: read("KANIDM_ADMIN_GROUP") ?? "zeug-admin",
          }
        : null,
    devLogin: read("DEV_LOGIN") === "true" && !production,
    mqtt: mqttUrl
      ? {
          url: mqttUrl,
          username: read("MQTT_USERNAME"),
          password: read("MQTT_PASSWORD"),
        }
      : null,
    mail: smtpUrl && mailFrom ? { smtpUrl, from: mailFrom } : null,
    linkCheckAllowedHosts:
      parseAllowedHosts(read("LINK_CHECK_ALLOWED_HOSTS")) ?? new Set(),
    productLookupUrl: read("PRODUCT_LOOKUP_URL") ?? DEFAULT_PRODUCT_LOOKUP_URL,
  }
}

/**
 * The settings of this server. Read on each call: it's cheap, and tests
 * point the save path at a temporary folder
 */
export function serverConfig(): ServerConfig {
  return parseServerConfig(process.env)
}

/** A folder under the save path, e.g. "items" or "backups" */
export function savedFolder(folder: string): string {
  return path.join(serverConfig().savePath, folder)
}
