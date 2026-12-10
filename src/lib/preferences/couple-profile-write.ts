import "server-only"

import { summarizeProfile } from "@/lib/ai/claude"
import { createClient } from "@/lib/supabase/server"
import { getCurrentWorkspace } from "@/lib/workspace/queries"
import { coupleFactsMd } from "./couple-facts"
import {
  PROFILE_CATEGORY,
  getCoupleProfile,
  getTripLines,
  loadCoupleFacts,
} from "./couple-profile-queries"

/** Rewrites the couple profile's taste lines from every trip's AI lines. No-op
 * when no trip has any. The replaced text becomes `previous_md`. */
export async function writeCoupleProfile(): Promise<void> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return
  const trips = await getTripLines(workspace.id)
  if (trips.length === 0) return
  const current = await getCoupleProfile(workspace.id)
  const summaryMd = await summarizeProfile({
    facts: coupleFactsMd(await loadCoupleFacts(workspace)),
    trips,
    currentMd: current?.summaryMd ?? "",
  })
  const supabase = await createClient()
  const { error } = await supabase.from("couple_summaries").upsert(
    {
      workspace_id: workspace.id,
      category: PROFILE_CATEGORY,
      summary_md: summaryMd,
      previous_md: current?.summaryMd || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "workspace_id,category" },
  )
  if (error) throw error
}
