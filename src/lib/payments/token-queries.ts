import { createClient } from "@/lib/supabase/server"

/** When your current phone token was made, or null when none exists. */
export async function getPaymentTokenCreatedAt(): Promise<string | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("payment_tokens")
    .select("created_at")
    .maybeSingle()
  return data?.created_at ?? null
}
