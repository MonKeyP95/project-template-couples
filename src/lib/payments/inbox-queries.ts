import { createClient } from "@/lib/supabase/server"

import type { PaymentItem } from "./inbox-types"

/** The trip's phone payments not yet added or dismissed, newest first. */
export async function getPaymentInbox(tripId: string): Promise<PaymentItem[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("payment_inbox")
    .select(
      "id, paid_by, raw_title, raw_text, amount_cents, currency, merchant, local_date, local_time, is_repeat",
    )
    .eq("trip_id", tripId)
    .is("dismissed_at", null)
    .order("received_at", { ascending: false })
  return (data ?? []).map((r) => ({
    id: r.id,
    paidBy: r.paid_by,
    rawTitle: r.raw_title,
    rawText: r.raw_text,
    amountCents: r.amount_cents,
    currency: r.currency,
    merchant: r.merchant,
    localDate: r.local_date,
    localTime: r.local_time,
    isRepeat: r.is_repeat,
  }))
}
