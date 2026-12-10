"use server"

import { revalidatePath } from "next/cache"

import { summarizeTrip, type TripLearning } from "@/lib/ai/claude"
import { createClient } from "@/lib/supabase/server"
import { listTripsForWorkspace, type TripListItem } from "@/lib/trips/list-queries"
import { getCurrentWorkspace } from "@/lib/workspace/queries"
import { writeCoupleProfile } from "./couple-profile-write"
import { gatherTripTasteSignals } from "./couple-summary-queries"
import type { LearnedCategory } from "./couple-summary-types"
import { getLikes } from "./likes-queries"
import type { LearnedLike } from "./likes-types"
import { factsLine, hasSignal, tripFacts } from "./trip-facts"
import {
  TRIP_CATEGORY,
  getTripLearning,
  loadFactsInput,
  tripsWithLearning,
} from "./trip-summary-queries"

const CATEGORIES: LearnedCategory[] = ["food", "activity", "accommodation", "transport"]

type DatedTrip = TripListItem & { startDate: string; endDate: string }

function isDated(t: TripListItem): t is DatedTrip {
  return t.startDate !== null && t.endDate !== null
}

async function tripSignals(tripId: string) {
  const lists = await Promise.all(CATEGORIES.map((c) => gatherTripTasteSignals(tripId, c)))
  return Object.fromEntries(CATEGORIES.map((c, i) => [c, lists[i]]))
}

async function likeNames(workspaceId: string) {
  const names: Partial<Record<LearnedCategory, string[]>> = {}
  for (const like of await getLikes(workspaceId)) {
    names[like.category] = [...(names[like.category] ?? []), like.name]
  }
  return names
}

async function learnTrip(
  trip: DatedTrip,
  workspaceId: string,
  currentMd: string,
): Promise<TripLearning> {
  const input = await loadFactsInput(trip)
  if (!hasSignal(input)) return { bulletsMd: "", likes: [] }
  return summarizeTrip({
    tripName: trip.name,
    facts: factsLine(tripFacts(input)),
    signals: await tripSignals(trip.id),
    currentMd,
    likeNames: await likeNames(workspaceId),
  })
}

/** Replaces this trip's learned like rows; typed rows and other trips' rows
 * are left alone. */
async function replaceTripLikes(tripId: string, workspaceId: string, likes: LearnedLike[]) {
  const supabase = await createClient()
  const { error } = await supabase.from("likes").delete().eq("trip_id", tripId)
  if (error) throw error
  if (!likes.length) return
  const rows = likes.map((l) => ({ ...l, workspace_id: workspaceId, trip_id: tripId }))
  const { error: insertError } = await supabase.from("likes").insert(rows)
  if (insertError) throw insertError
}

/** Writes the trip's summary and likes: AI output from its facts and signals,
 * or an empty row and no likes when the trip holds nothing. The replaced text
 * becomes `previous_md`. The summary is written last, so a failed likes write
 * leaves `likes_learned_at` unset and the trip is tried again. */
async function writeTripLearning(trip: DatedTrip, workspaceId: string): Promise<void> {
  const current = await getTripLearning(trip.id)
  const learning = await learnTrip(trip, workspaceId, current?.summaryMd ?? "")
  await replaceTripLikes(trip.id, workspaceId, learning.likes)
  const now = new Date().toISOString()
  const supabase = await createClient()
  const { error } = await supabase.from("trip_summaries").upsert(
    {
      trip_id: trip.id,
      category: TRIP_CATEGORY,
      summary_md: learning.bulletsMd,
      previous_md: current?.summaryMd || null,
      updated_at: now,
      likes_learned_at: now,
    },
    { onConflict: "trip_id,category" },
  )
  if (error) throw error
}

async function pastTrips(): Promise<{ workspaceId: string | null; trips: DatedTrip[] }> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return { workspaceId: null, trips: [] }
  const trips = (await listTripsForWorkspace(workspace.id)).past.filter(isDated)
  return { workspaceId: workspace.id, trips }
}

/** Learns every finished trip whose likes haven't been learned yet: trips with
 * no summary, and once more for trips summarized before likes existed. Runs
 * regardless of AI mode. A failed write stops the run; the trips left are
 * tried again on the next visit. */
export async function ensureTripSummaries(): Promise<{ written: number }> {
  const { workspaceId, trips } = await pastTrips()
  if (!workspaceId) return { written: 0 }
  const done = await tripsWithLearning(trips.map((t) => t.id))
  let written = 0
  try {
    for (const trip of trips.filter((t) => !done.has(t.id))) {
      await writeTripLearning(trip, workspaceId)
      written++
    }
  } catch (error) {
    console.error("[trip-learning] ensure failed:", error)
  }
  if (written) {
    await writeCoupleProfile().catch(() => {})
    revalidatePath("/profile")
  }
  return { written }
}

/** Rewrites one finished trip's summary; the old text can be brought back. */
export async function refreshTripLearning(tripId: string): Promise<{ error?: string }> {
  const { workspaceId, trips } = await pastTrips()
  const trip = trips.find((t) => t.id === tripId)
  if (!trip || !workspaceId) return { error: "Trip not found." }
  try {
    await writeTripLearning(trip, workspaceId)
    await writeCoupleProfile()
  } catch (error) {
    console.error("[trip-learning] refresh failed:", error)
    return { error: "Couldn't reach the assistant." }
  }
  revalidatePath("/profile")
  return {}
}

/** Brings back the text the last rewrite replaced (empty if there was none). */
export async function discardTripLearning(tripId: string): Promise<{ error?: string }> {
  const current = await getTripLearning(tripId)
  if (!current) return {}
  const supabase = await createClient()
  const { error } = await supabase
    .from("trip_summaries")
    .update({ summary_md: current.previousMd ?? "", previous_md: null })
    .eq("trip_id", tripId)
    .eq("category", TRIP_CATEGORY)
  revalidatePath("/profile")
  return error ? { error: error.message } : {}
}

/** Saves the couple's own edit of a trip's summary. */
export async function saveTripLearning(tripId: string, md: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("trip_summaries")
    .update({ summary_md: md, updated_at: new Date().toISOString() })
    .eq("trip_id", tripId)
    .eq("category", TRIP_CATEGORY)
  revalidatePath("/profile")
  return error ? { error: error.message } : {}
}
