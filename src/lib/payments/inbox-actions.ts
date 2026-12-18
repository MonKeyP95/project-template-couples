"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"

/** Takes a payment off the review list. The row is kept (hidden) so a later
 * Wallet re-post of the same notification is still recognised as a repeat. */
export async function dismissPayment(
  id: string,
  tripSlug: string,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("payment_inbox")
    .update({ dismissed_at: new Date().toISOString() })
    .eq("id", id)
  if (error) return { error: error.message }
  revalidatePath(`/trips/${tripSlug}`)
  return {}
}
