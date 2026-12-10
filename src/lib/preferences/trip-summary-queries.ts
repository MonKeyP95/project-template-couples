import "server-only"

import { createClient } from "@/lib/supabase/server"
import { getItineraryDays } from "@/lib/trips/itinerary-queries"
import type { TripListItem } from "@/lib/trips/list-queries"
import { getItineraryLocations } from "@/lib/trips/location-queries"
import type { FactsInput } from "./trip-facts"

/** The trip_summaries category of the one per-trip summary. */
export const TRIP_CATEGORY = "trip"

export interface TripLearning {
  summaryMd: string
  previousMd: string | null
}

/** Everything a dated trip's facts are counted from. */
export async function loadFactsInput(
  trip: TripListItem & { startDate: string; endDate: string },
): Promise<FactsInput> {
  const supabase = await createClient()
  const [locations, days, { data: rows }] = await Promise.all([
    getItineraryLocations(trip.id),
    getItineraryDays(trip.id),
    supabase
      .from("expenses")
      .select("category, amount_cents, home_amount_cents")
      .eq("trip_id", trip.id)
      .eq("is_settlement", false),
  ])
  return {
    name: trip.name,
    country: trip.country,
    startDate: trip.startDate,
    endDate: trip.endDate,
    currency: trip.homeCurrency,
    places: locations.map((l) => l.name),
    events: days.flatMap((d) =>
      d.events.map((e) => ({ text: e.text, category: e.category, rating: e.rating })),
    ),
    expenses: (rows ?? []).map((r) => ({
      category: r.category,
      cents: r.home_amount_cents ?? r.amount_cents,
    })),
  }
}

/** The stored per-trip summary, or null when none was written yet. */
export async function getTripLearning(tripId: string): Promise<TripLearning | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("trip_summaries")
    .select("summary_md, previous_md")
    .eq("trip_id", tripId)
    .eq("category", TRIP_CATEGORY)
    .maybeSingle()
  return data ? { summaryMd: data.summary_md ?? "", previousMd: data.previous_md } : null
}

/** Ids, among the given trips, whose summary row exists and whose likes have
 * been learned. */
export async function tripsWithLearning(tripIds: string[]): Promise<Set<string>> {
  if (tripIds.length === 0) return new Set()
  const supabase = await createClient()
  const { data } = await supabase
    .from("trip_summaries")
    .select("trip_id")
    .in("trip_id", tripIds)
    .eq("category", TRIP_CATEGORY)
    .not("likes_learned_at", "is", null)
  return new Set((data ?? []).map((r) => r.trip_id))
}
