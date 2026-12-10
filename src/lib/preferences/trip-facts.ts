// No runtime imports: a plain Node check script loads this file directly.

/** What one trip's facts are counted from: existing trip data, nothing stored. */
export interface FactsInput {
  name: string
  country: string | null
  startDate: string
  endDate: string
  /** The trip's home currency; every expense below is in it. */
  currency: string
  /** Itinerary location names, in order. */
  places: string[]
  events: { text: string; category?: string; rating?: number }[]
  /** Home-currency amounts, settlements left out. */
  expenses: { category: string; cents: number }[]
}

/** The counted facts of one trip. Never written by AI. */
export interface TripFacts {
  places: string[]
  country: string | null
  months: string[]
  days: number
  eventsPerDay: number
  /** Event category -> how many events carried it. */
  categories: Record<string, number>
  topRated: string[]
  spendPerDayCents: number | null
  stayPerNightCents: number | null
  currency: string
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" })
const DAY_MS = 86_400_000

function dayCount(start: string, end: string): number {
  return Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1)
}

/** Distinct short month names the trip touches, in order. */
function monthsOf(start: string, end: string): string[] {
  const months: string[] = []
  for (let t = Date.parse(start); t <= Date.parse(end); t += DAY_MS) {
    const m = MONTH.format(new Date(t))
    if (!months.includes(m)) months.push(m)
  }
  return months
}

function sumCents(expenses: FactsInput["expenses"]): number {
  return expenses.reduce((n, e) => n + e.cents, 0)
}

export function tripFacts(input: FactsInput): TripFacts {
  const days = dayCount(input.startDate, input.endDate)
  const categories: Record<string, number> = {}
  for (const e of input.events) {
    if (e.category) categories[e.category] = (categories[e.category] ?? 0) + 1
  }
  const spent = sumCents(input.expenses)
  const stay = sumCents(input.expenses.filter((e) => e.category === "Accommodation"))
  return {
    places: input.places.length ? input.places : [input.name],
    country: input.country,
    months: monthsOf(input.startDate, input.endDate),
    days,
    eventsPerDay: Math.round((input.events.length / days) * 10) / 10,
    categories,
    topRated: input.events.filter((e) => (e.rating ?? 0) >= 4).map((e) => e.text),
    spendPerDayCents: spent ? Math.round(spent / days) : null,
    stayPerNightCents: stay ? Math.round(stay / Math.max(1, days - 1)) : null,
    currency: input.currency,
  }
}

/** True when the trip holds anything to learn from. */
export function hasSignal(input: FactsInput): boolean {
  return input.events.length > 0 || input.expenses.length > 0
}

function money(cents: number, currency: string): string {
  return `${Math.round(cents / 100)} ${currency}`
}

/** The facts as one readable line, for the profile and the AI prompt. */
export function factsLine(f: TripFacts): string {
  const parts = [
    f.places.join(", ") + (f.country ? ` (${f.country})` : ""),
    f.months.join("-"),
    `${f.days} days`,
    `${f.eventsPerDay} things a day`,
  ]
  if (f.spendPerDayCents !== null) parts.push(`${money(f.spendPerDayCents, f.currency)}/day`)
  if (f.stayPerNightCents !== null) parts.push(`stay ${money(f.stayPerNightCents, f.currency)}/night`)
  if (f.topRated.length) parts.push(`loved: ${f.topRated.join(", ")}`)
  return parts.join(" · ")
}
