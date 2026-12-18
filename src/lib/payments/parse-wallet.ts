export interface ParsedPayment {
  amountCents: number
  currency: string
  /** The notification title, tidied; null when it is empty. */
  merchant: string | null
}

/** Google Wallet's text: "DKK 50.00 with Lån & Spar Visa/Dankort ••0039".
 * The space after the currency is a non-breaking one (U+00A0); `\s` takes both. */
const AMOUNT = /^([A-Z]{3})\s([\d.,]+)\swith /

/** "1,250.00", "1250,00" and "12" all read as euros-and-cents style amounts:
 * a separator followed by exactly two final digits is the decimal mark. */
function toCents(amount: string): number {
  const decimal = amount.match(/[.,](\d{2})$/)
  const whole = (decimal ? amount.slice(0, -3) : amount).replace(/[.,]/g, "")
  return Number(whole) * 100 + (decimal ? Number(decimal[1]) : 0)
}

/** Some terminals send "CAFE+STEFANSHUS"; a title with real spaces keeps its plus. */
function tidyMerchant(title: string): string | null {
  const trimmed = title.trim()
  if (!trimmed) return null
  return trimmed.includes(" ") ? trimmed : trimmed.replace(/\+/g, " ")
}

/** Reads a Google Wallet payment notification; null when it is not one. */
export function parseWalletNotification(title: string, text: string): ParsedPayment | null {
  const match = text.match(AMOUNT)
  if (!match) return null
  const amountCents = toCents(match[2])
  if (!(amountCents > 0)) return null
  return { amountCents, currency: match[1], merchant: tidyMerchant(title) }
}
