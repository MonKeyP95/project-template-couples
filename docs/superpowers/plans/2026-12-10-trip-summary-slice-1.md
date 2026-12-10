# Per-trip summary (slice 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every past trip gets one summary (counted facts + 2-4 AI lines), written automatically on the first Home/Profile visit after it ends, with refresh, discard and hand edits in Profile > History.

**Architecture:** Pure `tripFacts` over existing trip data; a `summarize-trip` agent descriptor; one `trip_summaries` row per trip with `category = 'trip'` and a new `previous_md` for discard; `ensureTripSummaries` server action fired from a client effect.

**Tech Stack:** Next.js 16 server actions, Supabase, `runAgent`.

**Spec:** `docs/superpowers/specs/2026-12-10-couple-profile-learning-design.md` (slice 1)

## Global Constraints
- Runs regardless of AI mode.
- Migration idempotent, pasted by hand.
- No test runner: pure logic is checked with a throwaway Node script (Node 24 strips types), the rest with `pnpm lint` + `tsc`.
- Dates in UI are `en-GB`. No emojis.

## Review Focus
1. Two tabs open: `ensureTripSummaries` twice at once may call the AI twice for the same trip; the upsert keeps one row (acceptable, note only).
2. A past trip with no events and no expenses: facts-only row, no AI call, never retried automatically.
3. Discard right after the first auto-write: summary becomes empty, `previous_md` null, and no auto rewrite follows.
4. Expenses in a foreign currency: use `home_amount_cents ?? amount_cents`, skip settlements.
5. A trip without itinerary locations: places fall back to the trip name.

---

### Task 1: Migration + pure facts

**Files:** Create `supabase/migrations/20261210000001_summary_previous.sql`, `src/lib/preferences/trip-facts.ts`

**Produces:**
```ts
export interface FactsInput {
  name: string; country: string | null; startDate: string; endDate: string; currency: string
  places: string[]
  events: { text: string; category?: string; rating?: number }[]
  expenses: { category: string; cents: number }[]   // home currency, no settlements
}
export interface TripFacts {
  places: string[]; country: string | null; months: string[]; days: number
  eventsPerDay: number; categories: Record<string, number>; topRated: string[]
  spendPerDayCents: number | null; stayPerNightCents: number | null; currency: string
}
export function tripFacts(input: FactsInput): TripFacts
export function factsLine(f: TripFacts): string   // one readable line, used in UI and prompt
export function hasSignal(input: FactsInput): boolean  // any event or expense
```
- [ ] Migration: `add column if not exists previous_md text` on `trip_summaries` and `couple_summaries`.
- [ ] `trip-facts.ts` has no runtime imports. `places` = locations, else `[name]`. `months` = distinct en-GB short month names across the dates. `stayPerNightCents` = Accommodation spend / max(1, days - 1). `topRated` = event texts rated >= 4.
- [ ] Node check: an 8-day Feb trip, 2 places, 16 events (one rated 5), expenses 1120 total, 665 Accommodation -> days 8, eventsPerDay 2, spendPerDay 140, stayPerNight 95, months ["Feb"]. Delete the script after.
- [ ] Lint + tsc. Commit.

### Task 2: Agent + server actions

**Files:** Create `src/lib/ai/agents/summarize-trip.ts`, `src/lib/preferences/trip-summary-queries.ts`, `src/lib/preferences/trip-summary-actions.ts`; Modify `src/lib/ai/claude.ts`

**Produces:**
- `summarizeTrip(input: { tripName: string; facts: string; signals: TasteSignal[]; currentMd: string }): Promise<string>` — 2-4 markdown bullets on taste and lessons; haiku-5-5 like `summarize-taste`; keeps hand edits.
- queries: `loadFactsInput(trip: TripListItem): Promise<FactsInput>`, `getTripLearning(tripId): Promise<{ summaryMd: string; previousMd: string | null } | null>`
- actions: `ensureTripSummaries(): Promise<{ written: number }>`, `refreshTripLearning(tripId)`, `discardTripLearning(tripId)`, `saveTripLearning(tripId, md)` — each `Promise<{ error?: string }>`, revalidating `/profile`.
- [ ] `writeTripLearning`: no signal -> upsert empty row; else AI with all four categories' `gatherTripTasteSignals`. Upsert moves the old `summary_md` to `previous_md`.
- [ ] `ensureTripSummaries`: past trips minus those with a `trip` row; write each in sequence.
- [ ] Discard: `summary_md = previous_md ?? ''`, `previous_md = null`.
- [ ] Lint + tsc. Commit.

### Task 3: UI

**Files:** Create `src/app/profile/trip-learning.tsx`, `src/components/ensure-trip-summaries.tsx`; Modify `src/app/profile/history-box.tsx`, `src/app/profile/page.tsx`, `src/app/home/page.tsx`, `src/app/profile/learned-summary.tsx`, `src/lib/preferences/couple-summary-actions.ts`, `src/lib/preferences/couple-summary-queries.ts`

- [ ] `TripLearning({ tripId, facts, summaryMd, previousMd })`: facts line, textarea saved on blur, "Refresh", "Discard" (when there is text). Empty summary shows "Writing it..." only until the row exists.
- [ ] `EnsureTripSummaries`: effect calls `ensureTripSummaries()` once (ref guard), `router.refresh()` when `written > 0`. Rendered on /home and /profile.
- [ ] History: past trips show `TripLearning` in place of the four category blocks; the journal rule keeps its meaning (hidden for a past trip that has a summary).
- [ ] Remove the now-unused per-trip path: `tripId` in `LearnedSummary`, `refreshTripSummary`, `saveTripSummary`, `getTripLearnedBlocks` (keep `getTripSummary`/`gatherTripTasteSignals`, still read elsewhere).
- [ ] Lint + tsc. Commit.

### Task 4: Wrap-up
- [ ] Ask to close the dev server if running; `pnpm build`.
- [ ] TODO.md entry (implemented, migration pending, in-app checks), DECISIONS row. Push, PR.
