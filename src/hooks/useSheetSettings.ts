import { useEffect, useState } from "react"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import {
  DEFAULT_SHEET_SETTINGS,
  type Offset,
  offsetFor,
  readSheetSettings,
  startOnSheet,
  templateFor,
  withOffset,
  withTemplate,
} from "@/src/lib/labelSheetPrint"

const SETTINGS_KEY = "msb-label-sheet-settings"

/**
 * The label page's sheet type and printer correction, remembered in this
 * browser, and the first free label of the user's sheet
 */
export function useSheetSettings() {
  const sheet = useLabelSheet()
  const [settings, setSettings] = useState(DEFAULT_SHEET_SETTINGS)
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    try {
      const stored = readSheetSettings(
        JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null"),
      )
      if (stored) setSettings(stored)
    } catch {
      // Unreadable: keep the defaults
    }
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    if (!isLoaded) return
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      // Not remembered, but still usable
    }
  }, [settings, isLoaded])

  const template = templateFor(settings)
  return {
    template,
    start: startOnSheet(sheet.startFor(template.id), template),
    offset: offsetFor(settings, template),
    setTemplate: (templateId: string) =>
      setSettings((s) => withTemplate(s, templateId)),
    setStart: (index: number) => sheet.setStart(template.id, index),
    setOffset: (next: Offset) =>
      setSettings((s) => withOffset(s, template, next)),
  }
}

export type SheetSettingsControls = ReturnType<typeof useSheetSettings>
