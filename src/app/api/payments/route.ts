import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { hashToken } from "@/lib/payments/hash-token"
import { parseWalletNotification } from "@/lib/payments/parse-wallet"

interface PaymentBody {
  title: string
  text: string
  /** The phone's clock: MacroDroid's "Date and Time", "yyyy-MM-dd HH:mm:ss". */
  when: string
  /** MacroDroid's {not_id}: the same on every re-post of one notification. */
  id?: string
}

const WHEN = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(:\d{2})?$/

function isPaymentBody(body: unknown): body is PaymentBody {
  const b = body as PaymentBody | null
  return typeof b?.title === "string" && typeof b.text === "string" && WHEN.test(b.when)
}

/**
 * MacroDroid posts each Google Wallet notification here with the phone's
 * bearer token. capture_payment keeps it only when the token's owner has a
 * trip running on the phone's date; otherwise nothing is stored.
 */
export async function POST(request: Request) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  )
  const auth = request.headers.get("authorization")
  const raw = await request.text()
  const response = await capture(supabase, auth, raw)

  // TEMPORARY: see payment_intake_debug migration.
  const { result } = (await response.clone().json()) as { result: string }
  await supabase.rpc("log_payment_attempt", {
    p_result: `${response.status} ${result}`,
    p_auth_start: auth?.slice(0, 11) ?? null,
    p_content_type: request.headers.get("content-type"),
    p_body: raw,
  })
  return response
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** Empty, or MacroDroid's token sent unfilled, means the phone gave no id. */
function notifId(id: string | undefined): string | null {
  return id && id !== "{not_id}" ? id : null
}

async function capture(
  supabase: SupabaseClient,
  auth: string | null,
  raw: string,
): Promise<Response> {
  const token = auth?.match(/^Bearer (\S+)$/)?.[1]
  if (!token) return Response.json({ result: "missing_token" }, { status: 400 })

  const body = parseJson(raw)
  if (!isPaymentBody(body)) return Response.json({ result: "bad_body" }, { status: 400 })
  const when = body.when.match(WHEN)!
  const parsed = parseWalletNotification(body.title, body.text)

  const { data, error } = await supabase.rpc("capture_payment", {
    p_token_hash: hashToken(token),
    p_source: "google_wallet",
    p_title: body.title,
    p_text: body.text,
    p_local_date: when[1],
    p_local_time: when[2],
    p_amount_cents: parsed?.amountCents ?? null,
    p_currency: parsed?.currency ?? null,
    p_merchant: parsed?.merchant ?? null,
    p_notif_id: notifId(body.id),
  })
  if (error) return Response.json({ result: "error", message: error.message }, { status: 500 })

  return Response.json({ result: data }, { status: data === "bad_token" ? 401 : 200 })
}
