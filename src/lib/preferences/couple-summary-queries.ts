import { createClient } from "@/lib/supabase/server"
import {
  inferRatingCategory,
  learnedCategoryToExpenseName,
  type LearnedCategory,
  type TasteSignal,
} from "./couple-summary-types"
import { expenseCategoryToLearned } from "@/lib/ai/discovery-types"
import { parseEvents } from "@/lib/trips/itinerary-types"

/** Rated places on one trip (strong signal). */
async function gatherTripRatingSignals(
  tripId: string,
  category: LearnedCategory,
): Promise<TasteSignal[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("event_ratings")
    .select("event_text, rating, note")
    .eq("trip_id", tripId)
    .eq("category", category)
    .order("created_at", { ascending: true })
  return (data ?? []).map((r) => ({
    text: r.event_text as string,
    kind: "rated" as const,
    rating: r.rating as number,
    note: (r.note as string | null) ?? undefined,
  }))
}

/** Un-rated itinerary events on one trip (weak "we did this" signal). */
async function gatherTripPlannedSignals(
  tripId: string,
  category: LearnedCategory,
): Promise<TasteSignal[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("itinerary_days")
    .select("events")
    .eq("trip_id", tripId)
  const signals: TasteSignal[] = []
  for (const row of data ?? []) {
    for (const e of parseEvents((row as { events: unknown }).events)) {
      if (e.rating !== undefined) continue
      if (inferRatingCategory(e.text) !== category) continue
      signals.push({ text: e.text, kind: "planned" })
    }
  }
  return signals
}

/** Category detail tags on one trip (weak intent signal). */
async function gatherTripWantedSignals(
  tripId: string,
  category: LearnedCategory,
): Promise<TasteSignal[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("expense_categories")
    .select("name, details")
    .eq("trip_id", tripId)
  const signals: TasteSignal[] = []
  for (const row of data ?? []) {
    const r = row as { name: string; details: string[] | null }
    if (expenseCategoryToLearned(r.name) !== category) continue
    for (const tag of r.details ?? []) signals.push({ text: tag, kind: "wanted" })
  }
  return signals
}

/** Real expenses on one trip in the category's budget bucket (title only, no
 * amount; settlements skipped). Empty for food/activity. */
async function gatherTripSpentSignals(
  tripId: string,
  category: LearnedCategory,
): Promise<TasteSignal[]> {
  const name = learnedCategoryToExpenseName(category)
  if (!name) return []
  const supabase = await createClient()
  const { data } = await supabase
    .from("expenses")
    .select("title")
    .eq("trip_id", tripId)
    .eq("category", name)
    .eq("is_settlement", false)
  return (data ?? []).map((r) => ({
    text: (r as { title: string }).title,
    kind: "used" as const,
  }))
}

/** The full corpus for one trip + category: rated + planned + wanted + used. */
export async function gatherTripTasteSignals(
  tripId: string,
  category: LearnedCategory,
): Promise<TasteSignal[]> {
  const [rated, planned, wanted, used] = await Promise.all([
    gatherTripRatingSignals(tripId, category),
    gatherTripPlannedSignals(tripId, category),
    gatherTripWantedSignals(tripId, category),
    gatherTripSpentSignals(tripId, category),
  ])
  return [...rated, ...planned, ...wanted, ...used]
}
