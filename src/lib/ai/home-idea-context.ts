import "server-only"

import { listTripsForWorkspace, type TripListItem } from "@/lib/trips/list-queries"
import { getTripLines } from "@/lib/preferences/couple-profile-queries"
import { localToday } from "@/lib/time/local-today"

const RECENT_TRIP_SUMMARIES = 5

function tripLine(t: TripListItem): string {
  const where = t.country ? `${t.name} (${t.country})` : t.name
  const when = t.startDate
    ? ` ${t.startDate}${t.endDate && t.endDate !== t.startDate ? ` to ${t.endDate}` : ""}`
    : ""
  return `${where}${when}`
}

/** What each of the newest finished trips taught, one line per trip. */
async function recentTripLessons(workspaceId: string): Promise<string | null> {
  const lines = (await getTripLines(workspaceId)).slice(0, RECENT_TRIP_SUMMARIES)
  if (!lines.length) return null
  const text = lines
    .map((l) => `${l.tripName}: ${l.summaryMd.replace(/\s*\n\s*/g, " ")}`)
    .join(" | ")
  return `What their most recent trips taught, newest first: ${text}`
}

/** Everything a home idea is built from except today's date and the profile
 * block: what they asked for, their trips and dreams (so the idea doesn't
 * repeat one) and what the newest finished trips taught. The cross-trip
 * profile file comes with the profile block. */
export async function buildHomeContext(
  workspaceId: string,
  ask: string | null,
): Promise<string> {
  const b = await listTripsForWorkspace(workspaceId)
  const known = (list: TripListItem[]) => list.map(tripLine).join("; ")
  return [
    ask ? `What they asked for: "${ask}".` : "They asked for any new trip idea.",
    b.past.length ? `Past trips: ${known(b.past)}.` : "No past trips in the app yet.",
    await recentTripLessons(workspaceId),
    `Planned and dreamed: ${known([...b.now, ...b.upcoming, ...b.dreams]) || "none"}.`,
    b.past.length
      ? "Places they already know (see the profile); don't suggest them or the " +
        "obvious neighbours, look further."
      : null,
  ]
    .filter(Boolean)
    .join(" ")
}

/** The home context with today's date in front, for seasons. How to pick
 * lives in the trip-idea agent's system prompt. */
export async function buildHomeIdeaPrompt(
  workspaceId: string,
  ask: string | null,
): Promise<string> {
  return `Today is ${await localToday()}. ${await buildHomeContext(workspaceId, ask)}`
}
