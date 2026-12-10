"use server"

import { redirect } from "next/navigation"

import { createClient } from "@/lib/supabase/server"
import { defaultLanding } from "@/lib/auth/landing"

export async function signUp(
  _prevState: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const displayName = String(formData.get("display_name") ?? "").trim()
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  const inviteToken = String(formData.get("invite_token") ?? "") || null

  if (!displayName || !email || !password) {
    return { error: "All fields are required." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName,
        ...(inviteToken ? { invite_token: inviteToken } : {}),
      },
    },
  })

  if (error) return { error: error.message }

  redirect("/home")
}

export async function signIn(
  _prevState: { error?: string } | null,
  formData: FormData,
): Promise<{ error?: string }> {
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  const next = String(formData.get("next") ?? "/home")

  if (!email || !password) {
    return { error: "Email and password are required." }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) return { error: error.message }

  // Constrain redirect to relative paths to prevent open-redirect via ?next=.
  // `//evil.com` is a protocol-relative URL — must reject paths starting with //.
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/home"
  // A plain sign-in (no explicit destination) lands on the active trip's
  // on-the-road page when one is running; an explicit ?next= is respected.
  const dest = safeNext === "/home" ? await defaultLanding() : safeNext
  redirect(dest)
}

/** Saves the signed-in user's display name. Throws, like the other form actions. */
export async function updateProfile(formData: FormData): Promise<void> {
  const displayName = String(formData.get("display_name") ?? "").trim()
  if (!displayName) throw new Error("Display name is required.")

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) throw new Error("Not signed in")

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName })
    .eq("id", userData.user.id)
  if (error) throw new Error(error.message)
}
