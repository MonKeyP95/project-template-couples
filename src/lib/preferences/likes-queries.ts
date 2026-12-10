import { createClient } from "@/lib/supabase/server"
import type { LearnedCategory } from "./couple-summary-types"
import { groupLikes, type Like } from "./likes-types"

type Row = {
  category: LearnedCategory
  name: string
  trip_id: string | null
  place: string | null
  trips: { name: string } | null
}

/** The workspace's likes, grouped, strongest first. */
export async function getLikes(workspaceId: string): Promise<Like[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("likes")
    .select("category, name, trip_id, place, trips(name)")
    .eq("workspace_id", workspaceId)
    .order("created_at")
    .returns<Row[]>()
  if (error) throw new Error(error.message)
  return groupLikes(
    data.map((r) => ({
      category: r.category,
      name: r.name,
      tripId: r.trip_id,
      tripName: r.trips?.name ?? null,
      place: r.place,
    })),
  )
}
