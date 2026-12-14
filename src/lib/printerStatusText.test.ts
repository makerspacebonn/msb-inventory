import { describe, expect, it } from "vitest"
import {
  connectionText,
  formatAge,
  formatUptime,
  wifiQuality,
} from "./printerStatusText"

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

describe("formatAge", () => {
  it.each([
    [-5 * SECOND, "vor 0 s"],
    [0, "vor 0 s"],
    [59 * SECOND, "vor 59 s"],
    [60 * SECOND, "vor 1 min"],
    [59 * MINUTE, "vor 59 min"],
    [HOUR, "vor 1 h 0 min"],
    [47 * HOUR + 59 * MINUTE, "vor 47 h 59 min"],
    [48 * HOUR, "vor 2 Tagen"],
    [100 * HOUR, "vor 4 Tagen"],
  ])("%i ms → %s", (ms, text) => {
    expect(formatAge(ms)).toBe(text)
  })
})

describe("formatUptime", () => {
  it.each([
    [0, "0 min"],
    [59 * 60, "59 min"],
    [3600 + 5 * 60, "1 h 5 min"],
    [86400 + 3 * 3600 + 59, "1 d 3 h"],
  ])("%i s → %s", (seconds, text) => {
    expect(formatUptime(seconds)).toBe(text)
  })
})

describe("wifiQuality", () => {
  it.each([
    [-50, "gut"],
    [-60, "gut"],
    [-61, "ok"],
    [-70, "ok"],
    [-71, "schwach"],
  ])("%i dBm → %s", (rssi, text) => {
    expect(wifiQuality(rssi)).toBe(text)
  })
})

describe("connectionText", () => {
  it.each([
    [null, "unbekannt"],
    [true, "verbunden"],
    [false, "getrennt"],
  ])("%s → %s", (connected, text) => {
    expect(connectionText(connected)).toBe(text)
  })
})
