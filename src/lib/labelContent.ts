import type { Item, Location } from "@/src/app/types"

/** What an item's or location's QR code and printed label show (UX-060) */
export type LabelContent = {
  /** The link the QR code opens */
  url: string
  name: string
  /** Line under the QR code on the downloaded PNG, e.g. "ID: 12" */
  caption: string
  /** Line the label printer prints under the QR code, e.g. "12" */
  printedId: string
  /** File name of the downloaded PNG, without extension */
  fileName: string
}

const fileSafe = (name: string) => name.replace(/[^a-zA-Z0-9]/g, "-")

export function itemLabel(
  item: Pick<Item, "id" | "name">,
  baseUrl: string,
): LabelContent {
  return {
    url: `${baseUrl}/i/${item.id}`,
    name: item.name,
    caption: `ID: ${item.id}`,
    printedId: item.id.toString(),
    fileName: `qr-${item.id}-${fileSafe(item.name)}`,
  }
}

/** "Ort" keeps location labels apart from item labels, which show the number */
export function locationLabel(
  location: Pick<Location, "id" | "name">,
  baseUrl: string,
): LabelContent {
  return {
    url: `${baseUrl}/l/${location.id}`,
    name: location.name,
    caption: `Ort ${location.id}`,
    printedId: `Ort ${location.id}`,
    fileName: `qr-ort-${location.id}-${fileSafe(location.name)}`,
  }
}
