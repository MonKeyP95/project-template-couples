"use server"

import { revalidatePath } from "next/cache"

import { summarizeTrip } from "@/lib/ai/claude"
import { createClient } from "@/lib/supabase/server"
import { listTripsForWorkspace, type TripListItem } from "@/lib/trips/list-queries"
import { getCurrentWorkspace } from "@/lib/workspace/queries"
import { writeCoupleProfile } from "./couple-profile-write"
import { gatherTripTasteSignals } from "./couple-summary-queries"
import type { LearnedCategory } from "./couple-summary-types"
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

/** Writes the trip's summary: AI lines from its facts and signals, or an empty
 * row when the trip holds nothing. The replaced text becomes `previous_md`. */
async function writeTripLearning(trip: DatedTrip): Promise<void> {
  const input = await loadFactsInput(trip)
  const current = await getTripLearning(trip.id)
  let summaryMd = ""
  if (hasSignal(input)) {
    const signals = (
      await Promise.all(CATEGORIES.map((c) => gatherTripTasteSignals(trip.id, c)))
    ).flat()
    summaryMd = await summarizeTrip({
      tripName: trip.name,
      facts: factsLine(tripFacts(input)),
      signals,
      currentMd: current?.summaryMd ?? "",
    })
  }
  const supabase = await createClient()
  const { error } = await supabase.from("trip_summaries").upsert(
    {
      trip_id: trip.id,
      category: TRIP_CATEGORY,
      summary_md: summaryMd,
      previous_md: current?.summaryMd || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "trip_id,category" },
  )
  if (error) throw error
}

async function pastTrips(): Promise<DatedTrip[]> {
  const workspace = await getCurrentWorkspace()
  if (!workspace) return []
  return (await listTripsForWorkspace(workspace.id)).past.filter(isDated)
}

/** Writes a summary for every finished trip that has none yet. Runs regardless
 * of AI mode; a trip that already has a row is never rewritten here. A failed
 * write stops the run; the trips left are tried again on the next visit. */
export async function ensureTripSummaries(): Promise<{ written: number }> {
  const trips = await pastTrips()
  const done = await tripsWithLearning(trips.map((t) => t.id))
  let written = 0
  try {
    for (const trip of trips.filter((t) => !done.has(t.id))) {
      await writeTripLearning(trip)
      written++
    }
  } catch {}
  if (written) {
    await writeCoupleProfile().catch(() => {})
    revalidatePath("/profile")
  }
  return { written }
}

/** Rewrites one finished trip's summary; the old text can be brought back. */
export async function refreshTripLearning(tripId: string): Promise<{ error?: string }> {
  const trip = (await pastTrips()).find((t) => t.id === tripId)
  if (!trip) return { error: "Trip not found." }
  try {
    await writeTripLearning(trip)
    await writeCoupleProfile()
  } catch {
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
