"use server"

import { randomBytes } from "node:crypto"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { hashToken } from "@/lib/payments/hash-token"

/** Replaces your phone token with a new one and returns it. The plain token is
 * shown this once; only its hash is stored. */
export async function createPaymentToken(): Promise<{ token?: string; error?: string }> {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { error: "Not signed in." }

  const token = randomBytes(24).toString("base64url")
  const { error: deleteError } = await supabase
    .from("payment_tokens")
    .delete()
    .eq("user_id", userData.user.id)
  if (deleteError) return { error: deleteError.message }

  const { error } = await supabase
    .from("payment_tokens")
    .insert({ user_id: userData.user.id, token_hash: hashToken(token) })
  if (error) return { error: error.message }

  revalidatePath("/profile")
  return { token }
}

/** Disconnects your phone: its payments are refused from now on. */
export async function revokePaymentToken(): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return { error: "Not signed in." }

  const { error } = await supabase
    .from("payment_tokens")
    .delete()
    .eq("user_id", userData.user.id)
  if (error) return { error: error.message }

  revalidatePath("/profile")
  return {}
}
