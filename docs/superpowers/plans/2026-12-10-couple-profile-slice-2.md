# Couple profile file (slice 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One short couple-profile file: facts counted across every past trip, plus 3-6 AI taste lines written from all trip summaries, shown in a new Profile box with refresh, discard and hand edits.

**Architecture:** Pure `coupleFacts` over each past trip's `TripFacts` (money converted to the workspace currency first); a `summarize-profile` agent descriptor; one `couple_summaries` row with `category = 'profile'` using the `previous_md` column from slice 1. The AI lines are rewritten after `ensureTripSummaries` writes any trip (once per batch) and after `refreshTripLearning`.

**Tech Stack:** Next.js 16 server actions, Supabase, `runAgent`.

**Spec:** `docs/superpowers/specs/2026-12-10-couple-profile-learning-design.md` (slice 2)

## Global Constraints
- Branch `feat/couple-profile` stacked on `feat/trip-summary` (#183 is open). Before merging #183 with `--delete-branch`, retarget this PR to `main` (memory: stacked PR closes on base delete).
- No migration: `couple_summaries.previous_md` already exists (slice 1), `category` is free text.
- Facts are never written by AI. The AI never sees raw numbers to rewrite; it reads the facts only as context.
- The profile must not narrow suggestions: the prompt says places they know are known, not preferred.
- Runs regardless of AI mode (spec decision 2026-12-10).
- No test runner: pure logic checked with a throwaway Node script (Node 24 strips types), the rest with `pnpm lint` + `tsc --noEmit`.
- Dates `en-GB`, no emojis.

## Review Focus
1. The same place spelled "lanzarote" and "Lanzarote" on two trips: one entry, x2, first-seen spelling.
2. A place appearing twice in one trip's locations: counts once for that trip.
3. A trip in another currency with no FX rate: left out of the money medians (null), never counted at its raw figure.
4. No past trip has any summary text: no AI call, no `profile` row written; the box still shows facts.
5. A hand-edited taste section, then a trip refresh: the rewrite gets the edited text as `currentMd`, and Discard brings the edited text back.

---

### Task 1: Pure couple facts + the file

**Files:** Create `src/lib/preferences/couple-facts.ts`

**Interfaces:**
- Consumes: `TripFacts` from `./trip-facts` (`import type` only; no runtime imports, so the Node script can load it).
- Produces:
```ts
export interface Counted { name: string; count: number }
export interface CoupleFacts {
  tripCount: number
  places: Counted[]      // count desc, then name; max 15
  countries: Counted[]   // count desc, then name
  months: Counted[]      // calendar order (Jan..Dec), only months travelled
  typicalDays: number            // median
  typicalPace: number            // median eventsPerDay, 1 decimal
  typicalSpendPerDayCents: number | null  // median of non-null
  typicalStayPerNightCents: number | null // median of non-null
  currency: string
  topRated: string[]     // most recent trip first; max 10
}
/** trips: newest first, money already in `currency` (null when unconverted). */
export function coupleFacts(trips: TripFacts[], currency: string): CoupleFacts
export function coupleFactsMd(f: CoupleFacts): string   // markdown bullets: "Places: Lanzarote x3, Lisbon", "Countries: ...", "Months: ...", "Typical trip: 8 days, 2 things a day", "Typical spend: 140 EUR/day, stay 95 EUR/night", "Loved: ..."
export function buildCoupleProfileMd(f: CoupleFacts, tasteMd: string): string  // "## Facts\n<facts>\n\n## Taste\n<taste or 'Not written yet.'>"
```
- Places and countries: case-insensitive key, counted once per trip, shown as `name` or `name xN` when N > 1. Median of an even count = mean of the middle two, rounded.

- [ ] **Step 1: Write the check script** `scratch/check-couple-facts.ts` (repo root, untracked) building three `TripFacts` by hand:
  - A: places `["Lanzarote", "lanzarote"]`, country Spain, months `["Feb"]`, 8 days, pace 2, spend 14000, stay 9500, topRated `["Cueva de los Verdes"]`
  - B: places `["Lanzarote"]`, Spain, `["Oct","Nov"]`, 6 days, pace 1, spend 10000, stay null, topRated `[]`
  - C: places `["Lisbon"]`, Portugal, `["Feb"]`, 4 days, pace 3, spend null, stay null
  
  Assert: `places` = `[{Lanzarote,2},{Lisbon,1}]`; `countries` = `[{Spain,2},{Portugal,1}]`; `months` = `[{Feb,2},{Oct,1},{Nov,1}]`; `typicalDays` 6; `typicalPace` 2; `typicalSpendPerDayCents` 12000; `typicalStayPerNightCents` 9500; `topRated` = `["Cueva de los Verdes"]`; `coupleFactsMd` contains `"Lanzarote x2"`; `coupleFacts([], "EUR")` returns `tripCount` 0 with null money and no throw.
- [ ] **Step 2:** `node scratch/check-couple-facts.ts` -> fails (module missing).
- [ ] **Step 3:** Implement `couple-facts.ts`.
- [ ] **Step 4:** Run the script -> all asserts pass. Delete `scratch/`.
- [ ] **Step 5:** `pnpm lint` + `pnpm exec tsc --noEmit` clean. Commit `Couple facts counted across past trips`.

### Task 2: Loader, agent, write path

**Files:** Create `src/lib/preferences/couple-profile-queries.ts`, `src/lib/ai/agents/summarize-profile.ts`, `src/lib/preferences/couple-profile-write.ts`, `src/lib/preferences/couple-profile-actions.ts`; Modify `src/lib/ai/claude.ts`, `src/lib/preferences/trip-summary-actions.ts`

**Interfaces:**
- Consumes: `loadFactsInput`, `getTripLearning`, `TRIP_CATEGORY` (trip-summary-queries); `tripFacts`; `listTripsForWorkspace`; `getRates`, `inverseRate`, `toHomeCents` (fx).
- Produces:
```ts
// couple-profile-queries.ts ("server-only")
export const PROFILE_CATEGORY = "profile"
export async function loadCoupleFacts(workspace: CurrentWorkspace): Promise<CoupleFacts>
export async function getCoupleProfile(workspaceId: string): Promise<{ summaryMd: string; previousMd: string | null } | null>
/** Past trips' stored AI lines, newest first, empty ones left out. */
export async function getTripLines(workspace: CurrentWorkspace): Promise<{ tripName: string; summaryMd: string }[]>

// agents/summarize-profile.ts, re-exported from claude.ts
export interface SummarizeProfileInput { facts: string; trips: { tripName: string; summaryMd: string }[]; currentMd: string }
export function summarizeProfile(input: SummarizeProfileInput): Promise<string>

// couple-profile-write.ts ("server-only")
/** Rewrites the profile's AI lines from all trip lines; no-op when there are none. Old text -> previous_md. */
export async function writeCoupleProfile(): Promise<void>

// couple-profile-actions.ts ("use server"), each revalidates /profile
export async function refreshCoupleProfile(): Promise<{ error?: string }>
export async function discardCoupleProfile(): Promise<{ error?: string }>
export async function saveCoupleProfile(md: string): Promise<{ error?: string }>
```
- `loadCoupleFacts`: past dated trips (`listTripsForWorkspace(...).past`, newest first), `tripFacts(await loadFactsInput(t))` each; for a trip whose `homeCurrency` differs from `workspace.currency`, scale `spendPerDayCents`/`stayPerNightCents` the way `getProfileBudgetData` does (`getRates(workspace.currency)` once, `toHomeCents(c, inverseRate(rate))`), and set both to null when there is no rate.
- Agent: haiku-5-5, maxTokens 1024, `mcpServers: []`, same shape as `summarize-trip`. Prompt pins: write 3 to 6 short markdown bullets on who they are as travellers across trips (taste, pace, stays, getting around, lessons); interpret, don't restate numbers; places they've been are places they already know, not a preference to repeat; keep what still holds from the current text (may hold their own edits); return only the bullets.
- `writeCoupleProfile`: workspace -> `getTripLines`; none -> return. Else `summarizeProfile({ facts: coupleFactsMd(await loadCoupleFacts(ws)), trips, currentMd })`, upsert `couple_summaries` `{ workspace_id, category: PROFILE_CATEGORY, summary_md, previous_md: current?.summaryMd || null, updated_at }` on `workspace_id,category`; throw on error.
- Discard: `summary_md = previous_md ?? ''`, `previous_md = null`. Save: upsert `summary_md` (row may not exist yet).

- [ ] **Step 1:** Queries + agent + `claude.ts` re-export.
- [ ] **Step 2:** `writeCoupleProfile` + the three actions (refresh returns `"Couldn't reach the assistant."` on a throw, like `refreshTripLearning`).
- [ ] **Step 3:** Hook into `trip-summary-actions.ts`: in `ensureTripSummaries`, after the loop, `if (written) await writeCoupleProfile().catch(() => {})` (once per batch, spec call); in `refreshTripLearning`, call `writeCoupleProfile()` inside the existing try after `writeTripLearning`.
- [ ] **Step 4:** Reason through the data path: `ensureTripSummaries` with zero new trips makes no profile call; a refresh with an empty trip summary still rewrites from the other trips' lines.
- [ ] **Step 5:** `pnpm lint` + `tsc --noEmit` clean. Commit `summarize-profile agent and couple profile actions`.

### Task 3: The Profile box

**Files:** Create `src/app/profile/learned-box.tsx` (server), `src/app/profile/couple-profile-taste.tsx` (client); Modify `src/app/profile/page.tsx`

**Interfaces:**
- Consumes: `loadCoupleFacts`, `getCoupleProfile`, `coupleFactsMd`-style rows from `CoupleFacts`, the three actions from Task 2.
- Produces: `LearnedBox({ workspace }: { workspace: CurrentWorkspace })`; `CoupleProfileTaste({ summaryMd, written }: { summaryMd: string; written: boolean })`.

- [ ] **Step 1:** `LearnedBox` in a `ProfileBox` titled "What we've learned", rendered in the left column after `LikesBox`. Hidden when `tripCount === 0`; otherwise intro line "The AI reads this before it suggests anything.", the facts as a read-only list (one row per `coupleFactsMd` line), then `CoupleProfileTaste` keyed on the stored text.
- [ ] **Step 2:** `CoupleProfileTaste`: same pattern as `TripLearning` (textarea saves on blur, Refresh, Discard when there is text, inline error). Placeholder when no row: "Written once your trips have summaries."
- [ ] **Step 3:** `pnpm lint` + `tsc --noEmit` clean. Commit `Profile box: what we've learned across trips`.

### Task 4: Wrap-up
- [ ] Ask the user to close the dev server if it runs; `pnpm build`.
- [ ] `docs/TODO.md`: slice 2 implemented, unverified in-app, with the checklist below. `docs/DECISIONS.md` row: profile rewritten once per ensure batch and on trip refresh, not on trip discard or hand edit; medians for "typical"; caps of 15 places / 10 loved.
- [ ] Push, open PR with base `feat/trip-summary` (`--body-file`).

## Success criteria
Verified by Claude:
1. `pnpm build`, `pnpm lint`, `tsc --noEmit` clean.
2. The Task 1 script passes every assert listed.
3. `ensureTripSummaries` calls `writeCoupleProfile` at most once per call, and not at all when it wrote nothing.
4. Refresh moves the old profile text to `previous_md`; discard restores it and clears `previous_md`.
5. No AI call when no trip has summary text.

Verified by the user in-app:
1. Profile shows a "What we've learned" box with places and counts (Lanzarote x3 if true), countries, months, typical trip and spend.
2. After the first visit, a few taste lines appear; Refresh rewrites them; Discard brings the previous text back; a hand edit survives a reload.
3. Refreshing one trip in History also updates the taste lines.
4. A trip in another currency doesn't distort typical spend.
