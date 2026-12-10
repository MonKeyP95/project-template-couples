// No runtime imports: a plain Node check script loads this file directly.
import type { TripFacts } from "./trip-facts"

export interface Counted {
  name: string
  count: number
}

/** Facts counted across every past trip. Never written by AI. */
export interface CoupleFacts {
  tripCount: number
  places: Counted[]
  countries: Counted[]
  /** Calendar order, only months travelled. */
  months: Counted[]
  typicalDays: number
  typicalPace: number
  typicalSpendPerDayCents: number | null
  typicalStayPerNightCents: number | null
  currency: string
  topRated: string[]
}

const MAX_PLACES = 15
const MAX_LOVED = 10
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"]

/** Counts names case-insensitively, once per trip, keeping the first spelling. */
function countPerTrip(perTrip: string[][]): Counted[] {
  const counts = new Map<string, Counted>()
  for (const names of perTrip) {
    const seen = new Set<string>()
    for (const name of names) {
      const key = name.trim().toLowerCase()
      if (!key || seen.has(key)) continue
      seen.add(key)
      const entry = counts.get(key) ?? { name: name.trim(), count: 0 }
      entry.count++
      counts.set(key, entry)
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2)
}

function present(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null)
}

/** `trips` newest first, money already in `currency` (null when unconverted). */
export function coupleFacts(trips: TripFacts[], currency: string): CoupleFacts {
  const months = countPerTrip(trips.map((t) => t.months)).sort(
    (a, b) => MONTHS.indexOf(a.name) - MONTHS.indexOf(b.name),
  )
  const pace = median(trips.map((t) => Math.round(t.eventsPerDay * 10)))
  return {
    tripCount: trips.length,
    places: countPerTrip(trips.map((t) => t.places)).slice(0, MAX_PLACES),
    countries: countPerTrip(trips.map((t) => (t.country ? [t.country] : []))),
    months,
    typicalDays: median(trips.map((t) => t.days)) ?? 0,
    typicalPace: (pace ?? 0) / 10,
    typicalSpendPerDayCents: median(present(trips.map((t) => t.spendPerDayCents))),
    typicalStayPerNightCents: median(present(trips.map((t) => t.stayPerNightCents))),
    currency,
    topRated: trips.flatMap((t) => t.topRated).slice(0, MAX_LOVED),
  }
}

function counted(items: Counted[]): string {
  return items.map((c) => (c.count > 1 ? `${c.name} x${c.count}` : c.name)).join(", ")
}

function money(cents: number, currency: string): string {
  return `${Math.round(cents / 100)} ${currency}`
}

/** The facts as markdown bullets, one per line. */
export function coupleFactsMd(f: CoupleFacts): string {
  const lines = [`- Trips: ${f.tripCount}`]
  if (f.places.length) lines.push(`- Places: ${counted(f.places)}`)
  if (f.countries.length) lines.push(`- Countries: ${counted(f.countries)}`)
  if (f.months.length) lines.push(`- Months: ${counted(f.months)}`)
  lines.push(`- Typical trip: ${f.typicalDays} days, ${f.typicalPace} things a day`)
  const spend: string[] = []
  if (f.typicalSpendPerDayCents !== null) spend.push(`${money(f.typicalSpendPerDayCents, f.currency)}/day`)
  if (f.typicalStayPerNightCents !== null) spend.push(`stay ${money(f.typicalStayPerNightCents, f.currency)}/night`)
  if (spend.length) lines.push(`- Typical spend: ${spend.join(", ")}`)
  if (f.topRated.length) lines.push(`- Loved: ${f.topRated.join(", ")}`)
  return lines.join("\n")
}

/** The couple profile file: counted facts, then the taste lines. */
export function buildCoupleProfileMd(f: CoupleFacts, tasteMd: string): string {
  return `## Facts\n${coupleFactsMd(f)}\n\n## Taste\n${tasteMd.trim() || "Not written yet."}`
}
