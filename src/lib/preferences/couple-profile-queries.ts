import "server-only"

import { createClient } from "@/lib/supabase/server"
import { getRates } from "@/lib/fx/get-rates"
import { inverseRate, toHomeCents } from "@/lib/fx/convert"
import { listTripsForWorkspace, type TripListItem } from "@/lib/trips/list-queries"
import type { CurrentWorkspace } from "@/lib/workspace/queries"
import { coupleFacts, type CoupleFacts } from "./couple-facts"
import { tripFacts, type TripFacts } from "./trip-facts"
import { getTripLearning, loadFactsInput } from "./trip-summary-queries"

/** The couple_summaries category of the couple profile's taste lines. */
export const PROFILE_CATEGORY = "profile"

type DatedTrip = TripListItem & { startDate: string; endDate: string }

/** Finished dated trips, newest first. */
async function pastTrips(workspaceId: string): Promise<DatedTrip[]> {
  return (await listTripsForWorkspace(workspaceId)).past.filter(
    (t): t is DatedTrip => t.startDate !== null && t.endDate !== null,
  )
}

/** Scales a trip's money to the workspace currency; null when there is no rate,
 * so an unconverted trip is left out of the medians. */
function toCurrency(
  f: TripFacts,
  from: string,
  to: string,
  rates: Record<string, number> | null,
): TripFacts {
  if (from === to) return f
  const foreignPerHome = rates?.[from]
  const scale = (c: number | null) =>
    c === null || !foreignPerHome ? null : toHomeCents(c, inverseRate(foreignPerHome))
  return {
    ...f,
    spendPerDayCents: scale(f.spendPerDayCents),
    stayPerNightCents: scale(f.stayPerNightCents),
    currency: to,
  }
}

/** Facts across every finished trip, money in the workspace currency. */
export async function loadCoupleFacts(
  workspace: Pick<CurrentWorkspace, "id" | "currency">,
): Promise<CoupleFacts> {
  const trips = await pastTrips(workspace.id)
  const foreign = trips.some((t) => t.homeCurrency !== workspace.currency)
  const rates = foreign ? await getRates(workspace.currency) : null
  const facts = await Promise.all(
    trips.map(async (t) =>
      toCurrency(tripFacts(await loadFactsInput(t)), t.homeCurrency, workspace.currency, rates),
    ),
  )
  return coupleFacts(facts, workspace.currency)
}

/** The stored taste lines, or null when none were written yet. */
export async function getCoupleProfile(
  workspaceId: string,
): Promise<{ summaryMd: string; previousMd: string | null } | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("couple_summaries")
    .select("summary_md, previous_md")
    .eq("workspace_id", workspaceId)
    .eq("category", PROFILE_CATEGORY)
    .maybeSingle()
  return data ? { summaryMd: data.summary_md ?? "", previousMd: data.previous_md } : null
}

/** Finished trips' stored AI lines, newest first, empty ones left out. */
export async function getTripLines(
  workspace: CurrentWorkspace,
): Promise<{ tripName: string; summaryMd: string }[]> {
  const trips = await pastTrips(workspace.id)
  const lines = await Promise.all(
    trips.map(async (t) => ({
      tripName: t.name,
      summaryMd: (await getTripLearning(t.id))?.summaryMd.trim() ?? "",
    })),
  )
  return lines.filter((l) => l.summaryMd)
}
