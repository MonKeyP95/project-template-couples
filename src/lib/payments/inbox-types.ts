/** A phone payment waiting on the trip's review list. */
export interface PaymentItem {
  id: string
  /** auth user id of the phone that sent it. */
  paidBy: string
  rawTitle: string
  rawText: string
  amountCents: number | null
  currency: string | null
  merchant: string | null
  /** yyyy-mm-dd, the phone's date. */
  localDate: string
  /** HH:mm:ss, the phone's clock; null when it was not sent. */
  localTime: string | null
  /** The phone sent this notification before: likely a Wallet re-post. */
  isRepeat: boolean
}
