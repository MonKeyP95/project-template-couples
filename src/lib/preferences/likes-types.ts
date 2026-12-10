// Pure types + helpers for the likes store. No server-only import, so client
// components can share them (the *-types.ts split rule).

import type { LearnedCategory } from "./couple-summary-types"

export const LIKE_CATEGORIES: LearnedCategory[] = [
  "food",
  "activity",
  "accommodation",
  "transport",
]

export const LIKE_LABEL: Record<LearnedCategory, string> = {
  food: "Food they like",
  activity: "Activities they like",
  accommodation: "Places to stay they like",
  transport: "Ways of getting around they like",
}

/** One stored sighting: typed when `tripId` is null, learned otherwise. */
export interface LikeRow {
  category: LearnedCategory
  name: string
  tripId: string | null
  tripName: string | null
  place: string | null
}

/** A like with its rows folded together. `trips` counts distinct trips. */
export interface Like {
  category: LearnedCategory
  name: string
  trips: number
  typed: boolean
  places: string[]
}

export function isLikeCategory(v: string): v is LearnedCategory {
  return (LIKE_CATEGORIES as string[]).includes(v)
}

/** Folds rows by category and case-insensitive name; strongest first, then
 * typed, then first seen. The display name is the first row's. */
export function groupLikes(rows: LikeRow[]): Like[] {
  const groups = new Map<string, { like: Like; tripIds: Set<string> }>()
  for (const row of rows) {
    const key = `${row.category}\u0000${row.name.toLowerCase()}`
    let group = groups.get(key)
    if (!group) {
      group = {
        like: { category: row.category, name: row.name, trips: 0, typed: false, places: [] },
        tripIds: new Set(),
      }
      groups.set(key, group)
    }
    addRow(group.like, group.tripIds, row)
  }
  return Array.from(groups.values())
    .map((g) => g.like)
    .sort((a, b) => b.trips - a.trips || Number(b.typed) - Number(a.typed))
}

function addRow(like: Like, tripIds: Set<string>, row: LikeRow): void {
  if (row.tripId === null) {
    like.typed = true
    return
  }
  tripIds.add(row.tripId)
  like.trips = tripIds.size
  const place = row.place ?? row.tripName
  if (place && !like.places.includes(place)) like.places.push(place)
}

/** The prompt form: "surf (2 trips: Famara, Bali), hiking (they said so)". */
export function likesLine(likes: Like[]): string {
  return likes
    .map((l) =>
      l.trips > 0
        ? `${l.name} (${l.trips} trip${l.trips === 1 ? "" : "s"}: ${l.places.join(", ")})`
        : `${l.name} (they said so)`,
    )
    .join(", ")
}

/** A like the per-trip summary call learned, ready to insert. */
export interface LearnedLike {
  category: LearnedCategory
  name: string
  place: string | null
}

/** Trims and validates the model's likes: drops blank names and unknown
 * categories, caps names at 40 chars, keeps the first of any case-insensitive
 * repeat (the unique index would reject it). */
export function cleanLearnedLikes(
  raw: { category?: string; name?: string; place?: string }[],
): LearnedLike[] {
  const seen = new Set<string>()
  const out: LearnedLike[] = []
  for (const r of raw) {
    const name = (r.name ?? "").trim().slice(0, 40)
    const category = r.category ?? ""
    const key = `${category}\u0000${name.toLowerCase()}`
    if (!name || !isLikeCategory(category) || seen.has(key)) continue
    seen.add(key)
    out.push({ category, name, place: r.place?.trim() || null })
  }
  return out
}

/** Escapes LIKE wildcards so an ilike match is exact (case-insensitive). */
export function likePattern(name: string): string {
  return name.replace(/[\\%_]/g, (c) => `\\${c}`)
}
