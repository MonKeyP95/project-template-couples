"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { getCurrentWorkspace } from "@/lib/workspace/queries"
import { PROFILE_CATEGORY, getCoupleProfile } from "./couple-profile-queries"
import { writeCoupleProfile } from "./couple-profile-write"

/** Rewrites the couple profile's taste lines; the old text can be brought back. */
export async function refreshCoupleProfile(): Promise<{ error?: string }> {
  try {
    await writeCoupleProfile()
  } catch {
    return { error: "Couldn't reach the assistant." }
  }
  revalidatePath("/profile")
  return {}
}

/** Brings back the text the last rewrite replaced (empty if there was none). */
export async function discardCoupleProfile(): Promise<{ error?: string }> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return { error: "Not signed in." }
  const current = await getCoupleProfile(workspace.id)
  if (!current) return {}
  const supabase = await createClient()
  const { error } = await supabase
    .from("couple_summaries")
    .update({ summary_md: current.previousMd ?? "", previous_md: null })
    .eq("workspace_id", workspace.id)
    .eq("category", PROFILE_CATEGORY)
  revalidatePath("/profile")
  return error ? { error: error.message } : {}
}

/** Saves the couple's own edit of the taste lines. */
export async function saveCoupleProfile(md: string): Promise<{ error?: string }> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return { error: "Not signed in." }
  const supabase = await createClient()
  const { error } = await supabase.from("couple_summaries").upsert(
    {
      workspace_id: workspace.id,
      category: PROFILE_CATEGORY,
      summary_md: md,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "workspace_id,category" },
  )
  revalidatePath("/profile")
  return error ? { error: error.message } : {}
}
