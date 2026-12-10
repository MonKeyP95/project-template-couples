// Shapes for the discovery agent (any category). Pure types — no server-only, no
// SDK import — so a client component can import DiscoverySuggestion to render
// results (the *-types.ts split rule).

import type { TasteLevel } from "./taste-types"

/** Which kind of place we are finding. Food, activity, and stay are live; the
 * door may show other categories as inactive. */
export type DiscoveryCategory = "food" | "activity" | "stay"

/** The expense category an event gets when added from the discovery door.
 * Resolved against the trip's real categories at expense time; falls back to
 * Other when the trip has no category by this name. */
export function mapDiscoveryCategory(category: DiscoveryCategory): string {
  if (category === "food") return "Dining out"
  if (category === "activity") return "Activities"
  return "Accommodation"
}

/** Reverse of mapDiscoveryCategory: an expense-category name back to a learned
 * category. Only Dining out/Drinks (both "food") and Activities are learnable;
 * everything else (Transport, Accommodation, Other, ...) returns null. */
export function expenseCategoryToLearned(name: string): DiscoveryCategory | null {
  if (name === "Dining out" || name === "Drinks") return "food"
  if (name === "Activities") return "activity"
  return null
}

/** What we ask Claude to find — the category, a trip's facts, the couple's
 * tastes, and the in-the-moment inputs (craving + walkable-from-anchor). */
export interface DiscoveryQuery {
  category: DiscoveryCategory
  /** e.g. "Lombok, Indonesia". */
  destination: string
  /** Human label for when, e.g. "dinner tonight". Unused for activity. */
  when: string
  /** One of the dining-preferences bands ("any" | "budget" | "mid" | "splurge"). */
  budgetBand: string
  vibeTags: string[]
  dietary: string[]
  cuisines: string[]
  /** Couple activities (slice 2), e.g. "surf, hike, museums". */
  activities: string[]
  /** This-trip layer from the trip profile. */
  trip: { brief: string }
  /** In-the-moment "what do you feel like?"; "" when unset. Highest-priority signal. */
  craving: string
  /** Proximity anchor for walkable search; "" when unset. */
  near: string
  /** On-foot hard constraint. */
  walkable: boolean
  /** Likes learned on past trips for this category, with trip counts and
   * places; "" when none. A strong, evidence-based couple signal. */
  learned: string
  /** How adventurous to be, from the assistant-wide taste dial. */
  taste: TasteLevel
}

/** One grounded, cited suggestion. */
export interface DiscoverySuggestion {
  name: string
  /** One sentence on why it fits this couple/trip. */
  why: string
  /** Neighbourhood or area. */
  area: string
  /** Rough cost feel as text (e.g. "mid-range") — never an invented exact price. */
  priceHint: string
  /** A real URL from the web search that backs this suggestion. */
  sourceUrl: string
}
