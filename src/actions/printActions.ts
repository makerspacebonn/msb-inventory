import { createServerFn } from "@tanstack/react-start"
import mqtt from "mqtt"
import { v4 as uuidv4 } from "uuid"
import z from "zod/v4"
import { AppError } from "@/src/lib/errors"
import { input } from "@/src/lib/input"
import {
  canPrint,
  listPrinterOptions,
  printTargetSchema,
  printTopic,
  resultTopic,
  targetKey,
} from "@/src/lib/labelPrinterTargets"
import { log } from "@/src/lib/log"
import { printerErrorMessage } from "@/src/lib/printerErrors"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"

const printLabelSchema = z.object({
  link: z.string(),
  name: z.string(),
  id: z.string(),
  target: printTargetSchema,
})

type PrintResult = {
  printId: string
  success: boolean
  error?: string
}

export const printLabelFn = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(printLabelSchema))
  .handler(async ({ data }): Promise<{ success: boolean; error?: string }> => {
    const brokerUrl = process.env.MQTT_BROKER_URL
    const username = process.env.MQTT_USERNAME
    const password = process.env.MQTT_PASSWORD

    if (!brokerUrl) {
      throw new AppError(
        "NOT_CONFIGURED",
        "Der Etikettendrucker ist nicht eingerichtet (MQTT).",
      )
    }

    // Only publish to printers the monitor has seen: the topic comes from
    // user input, and a job for an unknown printer would just time out
    const { getLabelPrinterSnapshot } = await import(
      "@/src/lib/labelPrinterMonitor"
    )
    const snapshot = getLabelPrinterSnapshot()
    const { target, ...content } = data
    const printer = listPrinterOptions(
      snapshot.devices,
      snapshot.serverTime,
    ).find((o) => o.key === targetKey(target))
    if (!printer) {
      throw new AppError("NOT_FOUND", "Dieser Labeldrucker ist nicht bekannt.")
    }
    if (!printer.online) {
      throw new AppError("PRINTER_OFFLINE", "Dieser Labeldrucker ist offline.")
    }
    if (printer.connected === false) {
      throw new AppError(
        "PRINTER_OFFLINE",
        "Dieser Labeldrucker ist nicht verbunden.",
      )
    }
    if (!canPrint(printer)) {
      throw new AppError(
        "PRINTER_OFFLINE",
        "Dieser Labeldrucker hat seine Etikettengröße noch nicht gemeldet.",
      )
    }
    const topic = printTopic(target)
    const resultsTopic = resultTopic(target)

    const printId = uuidv4()
    const { buildPrintJob } = await import("@/src/lib/labelRender/printJob")
    const job = buildPrintJob(printer, content, printId)
    if (!job.ok) {
      throw new AppError(
        "INVALID_INPUT",
        job.reason === "link_too_long" || job.reason === "too_large"
          ? "Der Link oder Name ist zu lang für ein Label."
          : "Das Label passt nicht auf das eingelegte Etikett dieses Druckers.",
      )
    }

    return new Promise((resolve) => {
      const client = mqtt.connect(brokerUrl, {
        username,
        password,
        connectTimeout: 10000,
        rejectUnauthorized: true,
      })

      const timeout = setTimeout(() => {
        client.end()
        resolve({
          success: false,
          error: "Zeitüberschreitung beim Warten auf Druckergebnis",
        })
      }, 30000)

      client.on("connect", () => {
        // Subscribe to result topic first
        client.subscribe(resultsTopic, { qos: 1 }, (err) => {
          if (err) {
            clearTimeout(timeout)
            client.end()
            resolve({
              success: false,
              error: "Fehler beim Abonnieren des Ergebnis-Topics",
            })
            return
          }

          client.publish(topic, job.payload, { qos: 1 }, (err) => {
            if (err) {
              clearTimeout(timeout)
              client.end()
              log.error("Sending the label to the printer failed", {
                error: err,
              })
              resolve({
                success: false,
                error: "Fehler beim Senden an den Drucker",
              })
            } else {
              log.info("Label sent to the printer", { printId, topic })
            }
          })
        })
      })

      client.on("message", (receivedTopic, payload) => {
        if (receivedTopic === resultsTopic) {
          try {
            const result: PrintResult = JSON.parse(payload.toString())

            // Only handle result for our printId
            if (result.printId === printId) {
              clearTimeout(timeout)
              client.end()

              if (result.success) {
                resolve({ success: true })
              } else {
                resolve({
                  success: false,
                  error: printerErrorMessage(result.error),
                })
              }
            }
          } catch (e) {
            log.error("The printer's answer is unreadable", { error: e })
          }
        }
      })

      client.on("error", (err) => {
        clearTimeout(timeout)
        log.error("Connecting to the MQTT broker failed", { error: err })
        client.end()
        resolve({ success: false, error: "Verbindungsfehler zum MQTT-Broker" })
      })
    })
  })
