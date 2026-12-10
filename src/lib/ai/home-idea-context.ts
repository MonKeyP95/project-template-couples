import "server-only"

import { listTripsForWorkspace, type TripListItem } from "@/lib/trips/list-queries"
import { localToday } from "@/lib/time/local-today"

function tripLine(t: TripListItem): string {
  const where = t.country ? `${t.name} (${t.country})` : t.name
  const when = t.startDate
    ? ` ${t.startDate}${t.endDate && t.endDate !== t.startDate ? ` to ${t.endDate}` : ""}`
    : ""
  return `${where}${when}`
}

/** Everything a home idea is built from except today's date and the profile
 * block: what they asked for and their trips and dreams (so the idea doesn't
 * repeat one). What was learned on past trips comes with the profile block, as
 * the couple profile file. */
export async function buildHomeContext(
  workspaceId: string,
  ask: string | null,
): Promise<string> {
  const b = await listTripsForWorkspace(workspaceId)
  const known = (list: TripListItem[]) => list.map(tripLine).join("; ")
  return [
    ask ? `What they asked for: "${ask}".` : "They asked for any new trip idea.",
    b.past.length ? `Past trips: ${known(b.past)}.` : "No past trips in the app yet.",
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
