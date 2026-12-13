// Product barcodes (UX-050): EAN-13, EAN-8 and UPC-A (12 digits)

const LENGTHS = new Set([8, 12, 13])

/** Whether the last digit is the right check digit (GS1 mod 10) */
function hasValidCheckDigit(digits: string): boolean {
  const body = [...digits.slice(0, -1)].reverse()
  const sum = body.reduce(
    (total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 3 : 1),
    0,
  )
  return (10 - (sum % 10)) % 10 === Number(digits.at(-1))
}

/**
 * The barcode number as typed or scanned, without spaces and dashes, if it
 * is a valid EAN-8, UPC-A or EAN-13; else null
 */
export function parseEan(text: string): string | null {
  const digits = text.replace(/[\s-]/g, "")
  if (!/^\d+$/.test(digits) || !LENGTHS.has(digits.length)) return null
  return hasValidCheckDigit(digits) ? digits : null
}

/** The name of the property that keeps an item's barcode */
export const EAN_PROPERTY = "EAN"
