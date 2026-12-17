import { createClient } from "@supabase/supabase-js"

import { hashToken } from "@/lib/payments/hash-token"

interface PaymentBody {
  title: string
  text: string
  local_date: string
  /** The phone's clock, "HH:mm". Optional. */
  local_time?: string
}

function isPaymentBody(body: unknown): body is PaymentBody {
  const b = body as PaymentBody | null
  return (
    typeof b?.title === "string" &&
    typeof b.text === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(b.local_date) &&
    (b.local_time === undefined || /^\d{1,2}:\d{2}$/.test(b.local_time))
  )
}

/**
 * MacroDroid posts each Google Wallet notification here with the phone's
 * bearer token. capture_payment keeps it only when the token's owner has a
 * trip running on the phone's date; otherwise nothing is stored.
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
  if (!token) return Response.json({ result: "missing_token" }, { status: 400 })

  const body: unknown = await request.json().catch(() => null)
  if (!isPaymentBody(body)) return Response.json({ result: "bad_body" }, { status: 400 })

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  )
  const { data, error } = await supabase.rpc("capture_payment", {
    p_token_hash: hashToken(token),
    p_source: "google_wallet",
    p_title: body.title,
    p_text: body.text,
    p_local_date: body.local_date,
    p_local_time: body.local_time ?? null,
  })
  if (error) return Response.json({ result: "error", message: error.message }, { status: 500 })

  return Response.json({ result: data }, { status: data === "bad_token" ? 401 : 200 })
}
