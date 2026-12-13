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

// The printer's answer comes over MQTT, so it's checked before it's used
const printResultSchema = z.object({
  printId: z.string(),
  success: z.boolean(),
  error: z.string().optional(),
})

export const printLabelFn = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(printLabelSchema))
  .handler(async ({ data }): Promise<void> => {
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

    return new Promise<void>((resolve, reject) => {
      const client = mqtt.connect(brokerUrl, {
        username,
        password,
        connectTimeout: 10000,
        rejectUnauthorized: true,
      })
      // Ends the connection and settles once: printed, or why not
      const finish = (failure?: AppError) => {
        clearTimeout(timeout)
        client.end()
        if (failure) reject(failure)
        else resolve()
      }
      const unreachable = (message: string) =>
        finish(new AppError("PRINTER_OFFLINE", message))

      const timeout = setTimeout(
        () => unreachable("Der Drucker hat nicht rechtzeitig geantwortet."),
        30000,
      )

      client.on("connect", () => {
        // Subscribe to result topic first
        client.subscribe(resultsTopic, { qos: 1 }, (err) => {
          if (err) {
            log.error("Subscribing to the print results failed", { error: err })
            unreachable("Der Drucker ist gerade nicht erreichbar.")
            return
          }

          client.publish(topic, job.payload, { qos: 1 }, (err) => {
            if (err) {
              log.error("Sending the label to the printer failed", {
                error: err,
              })
              unreachable("Das Label konnte nicht an den Drucker gehen.")
            } else {
              log.info("Label sent to the printer", { printId, topic })
            }
          })
        })
      })

      client.on("message", (receivedTopic, payload) => {
        if (receivedTopic !== resultsTopic) return
        try {
          const result = printResultSchema.parse(JSON.parse(payload.toString()))
          // Only handle result for our printId
          if (result.printId !== printId) return
          finish(
            result.success
              ? undefined
              : new AppError("PRINT_FAILED", printerErrorMessage(result.error)),
          )
        } catch (e) {
          log.error("The printer's answer is unreadable", { error: e })
        }
      })

      client.on("error", (err) => {
        log.error("Connecting to the MQTT broker failed", { error: err })
        unreachable("Der Drucker ist gerade nicht erreichbar.")
      })
    })
  })
