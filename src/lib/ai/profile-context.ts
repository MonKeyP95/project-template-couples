import { buildCoupleProfileMd } from "@/lib/preferences/couple-facts"
import { getCoupleProfile, loadCoupleFacts } from "@/lib/preferences/couple-profile-queries"
import { getCoupleSummary } from "@/lib/preferences/couple-summary-queries"
import { getDiningPreferences } from "@/lib/preferences/dining-queries"
import { getLikes } from "@/lib/preferences/likes-queries"
import { LIKE_CATEGORIES, LIKE_LABEL, likesLine } from "@/lib/preferences/likes-types"
import { getTripExpenseCategories } from "@/lib/trips/expense-queries"
import { getTripProfile } from "@/lib/trips/queries"
import { createClient } from "@/lib/supabase/server"

/** A compact "who this couple is" block for suggestion prompts. Reads the trip
 * profile + trip category detail tags (trip-scoped) and the couple's own
 * description and home country, dining taste + learned summaries and the couple
 * profile file (workspace-scoped). Every piece is omitted when empty, so a bare trip yields
 * a short string and a profile-less workspace yields "".
 * Suggest-only: reads, never writes. */
export async function buildProfileBlock(
  workspaceId: string,
  tripId?: string,
): Promise<string> {
  const parts: string[] = []

  const about = await getWorkspaceAbout(workspaceId)
  if (about.homeCountry)
    parts.push(
      `They live in ${about.homeCountry}; trips usually start from there (do not assume what is reachable from it).`,
    )
  if (about.description)
    parts.push(
      `In their own words (general background; weigh below what they rated and planned): ${about.description}`,
    )

  if (tripId) {
    const profile = await getTripProfile(tripId)
    if (profile.idea.trim()) parts.push(`Trip idea: ${profile.idea.trim()}.`)
    if (profile.stay.trim()) parts.push(`Where they'll sleep: ${profile.stay.trim()}.`)
    if (profile.move.trim())
      parts.push(`Getting around: ${profile.move.trim()}.`)
    if (profile.acts.trim()) parts.push(`Plans to do: ${profile.acts.trim()}.`)
    if (profile.food.trim()) parts.push(`Food: ${profile.food.trim()}.`)
    if (profile.avoid.trim())
      parts.push(`Avoid, treat as a hard constraint: ${profile.avoid.trim()}.`)

    const cats = await getTripExpenseCategories(tripId)
    const detailed = cats
      .filter((c) => c.details.length)
      .map((c) => `${c.name} (${c.details.join(", ")})`)
    if (detailed.length) parts.push(`Category notes: ${detailed.join("; ")}.`)
  }

  const dining = await getDiningPreferences(workspaceId)
  if (dining.budgetBand !== "any")
    parts.push(`Dining budget: ${dining.budgetBand}.`)
  if (dining.dietary.length) parts.push(`Dietary: ${dining.dietary.join(", ")}.`)

  const likes = await getLikes(workspaceId)
  for (const category of LIKE_CATEGORIES) {
    const list = likes.filter((l) => l.category === category)
    if (list.length) parts.push(`${LIKE_LABEL[category]}: ${likesLine(list)}.`)
  }

  const food = await getCoupleSummary(workspaceId, "food")
  if (food.summaryMd.trim())
    parts.push(`Learned about their food taste: ${food.summaryMd.trim()}`)
  const activity = await getCoupleSummary(workspaceId, "activity")
  if (activity.summaryMd.trim())
    parts.push(`Learned about their activity taste: ${activity.summaryMd.trim()}`)

  const profileFile = await buildProfileFile(workspaceId, about.currency)
  if (profileFile) parts.push(profileFile)

  return parts.join(" ")
}

async function getWorkspaceAbout(
  workspaceId: string,
): Promise<{ description: string; homeCountry: string; currency: string }> {
  const supabase = await createClient()
  const { data } = await supabase
    .from("workspaces")
    .select("description, home_country, currency")
    .eq("id", workspaceId)
    .single()
  return {
    description: data?.description.trim() ?? "",
    homeCountry: data?.home_country.trim() ?? "",
    currency: data?.currency ?? "",
  }
}

/** The couple profile file, framed as context; "" before any trip has ended. */
async function buildProfileFile(workspaceId: string, currency: string): Promise<string> {
  const facts = await loadCoupleFacts({ id: workspaceId, currency })
  if (facts.tripCount === 0) return ""
  const taste = (await getCoupleProfile(workspaceId))?.summaryMd ?? ""
  return (
    `What the app learned across their finished trips (context; places they've ` +
    `been are known, not a preference to repeat):\n${buildCoupleProfileMd(facts, taste)}`
  )
}
