"use server"

import { revalidatePath } from "next/cache"

import { generateTripIdeas } from "@/lib/ai/claude"
import { buildAssistantContext } from "@/lib/ai/assistant-context"
import { buildHomeContext } from "@/lib/ai/home-idea-context"
import { clearPills, insertIdeas, listPills, recentLabels } from "@/lib/ai/home-idea-queries"
import { createClient } from "@/lib/supabase/server"
import { localToday } from "@/lib/time/local-today"
import { getCurrentWorkspace } from "@/lib/workspace/queries"

const SET_SIZE = 3

/** `fresh` ("new ideas") replaces the pills with a new set, the old ones moving
 * to the earlier list. Otherwise it only tops the pills up to three, adding
 * just the missing ones; with three showing it does nothing. Not gated on AI
 * mode. */
export async function refreshHomeIdeas(fresh: boolean): Promise<{ error?: string }> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return { error: "Not signed in." }

  const pills = await listPills(workspace.id)
  const count = fresh ? SET_SIZE : SET_SIZE - pills.length
  if (count <= 0) return {}

  const { profileBlock, tasteDirective } = await buildAssistantContext(workspace.id)
  const suggested = await recentLabels(workspace.id)
  try {
    const ideas = await generateTripIdeas(
      [
        `Today is ${await localToday()}.`,
        await buildHomeContext(workspace.id, null),
        profileBlock ? `Who they are: ${profileBlock} ${tasteDirective}` : "",
        suggested.length ? `Already suggested, pick others: ${suggested.join(", ")}.` : "",
      ].join(" "),
      count,
    )
    if (fresh) await clearPills(workspace.id)
    await insertIdeas(workspace.id, ideas, true)
  } catch {
    return { error: "Couldn't reach the assistant." }
  }
  revalidatePath("/home")
  return {}
}

/** Takes an idea off the pills; it stays in the earlier list. */
export async function dismissHomeIdea(id: string): Promise<void> {
  const supabase = await createClient()
  await supabase.from("trip_ideas").update({ on_pills: false }).eq("id", id)
  revalidatePath("/home")
}

/** Deletes an idea for good. */
export async function deleteHomeIdea(id: string): Promise<void> {
  const supabase = await createClient()
  await supabase.from("trip_ideas").delete().eq("id", id)
  revalidatePath("/home")
}
