# Likes store, slice 2 (per-trip call emits likes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The per-trip `summarize-trip` call returns the trip's summary bullets *and* its learned likes. `writeTripLearning` replaces that trip's like rows, and every finished trip is relearned once through a new `likes_learned_at` column.

**Architecture:** `summarize-trip` moves from free text to a forced tool (`record_trip_learning`) returning `{ bullets, likes[] }`. Its input carries signals grouped by category and the workspace's existing like names so the model reuses them. A pure `cleanLearnedLikes` trims, validates and de-duplicates the model's likes before insert. `writeTripLearning` deletes the trip's like rows, inserts the cleaned ones, then upserts the summary with `likes_learned_at = now()`. `tripsWithLearning` only counts trips whose `likes_learned_at` is set, so `ensureTripSummaries` relearns every old trip once.

**Tech Stack:** Next.js 16 Server Actions, Supabase (`@supabase/ssr`), `@anthropic-ai/sdk` tool use via the shared `runAgent`/registry.

**Spec:** `docs/superpowers/specs/2026-12-10-likes-store-design.md` (slice 2)

## Global Constraints

- No test framework; don't add one. Pure logic is checked with a throwaway Node script in the scratchpad (Node 24 strips TS types). Everything else: `pnpm lint`, `pnpm build`.
- Ask the user to stop `pnpm dev` before the first `pnpm build`.
- Migrations are pasted by hand, re-runnable, one shared DB for local and prod.
- Categories are `LearnedCategory` (`food | activity | accommodation | transport`); `isLikeCategory` from `likes-types.ts` validates them.
- Like names are trimmed and capped at 40 chars, same as `addLike`.
- The model is told to emit likes backed by ratings of 4 or more or by real bookings ("used"), not by plans or wishes alone.
- Don't touch `summarize-taste`, `couple_summaries`, `LearnedSummary` (slice 3). `signalToLine` stays imported from `summarize-taste.ts` until slice 3 moves it.
- No emojis, sparse comments, short functions. Controller does all git; commit after each task.

## Review Focus

1. Model returns "Surf" and "surf" (or the same like twice) for one trip: one row inserted, no unique-index failure. Pinned in Task 2's script.
2. Model returns a blank name, an unknown category ("stay") or a 60-char name: blank and unknown dropped, long name cut to 40. Pinned in Task 2's script.
3. Trip with no signal (`hasSignal` false): no AI call, the trip's old like rows are deleted, summary row written empty with `likes_learned_at` set, so it isn't retried forever.
4. Like insert fails after the delete: the summary upsert doesn't run, `likes_learned_at` stays null, the trip is retried on the next visit (writes are ordered delete, insert, upsert).
5. Model reuses an existing name with different case ("Seafood" vs typed "seafood"): it groups as one like via `lower(name)`; no code needed, but the prompt hands over names as stored.

---

### Task 1: Migration — `trip_summaries.likes_learned_at`

**Files:**
- Create: `supabase/migrations/20261210000003_likes_learned_at.sql`

**Interfaces:**
- Produces: column `public.trip_summaries.likes_learned_at timestamptz` (nullable, no default).

- [ ] **Step 1: Write the migration** — header comment in the style of `20261210000001_summary_previous.sql`, then `alter table public.trip_summaries add column if not exists likes_learned_at timestamptz;`
- [ ] **Step 2: Hand it to the user.** Paste into the Supabase SQL editor, run twice. Expected: both runs succeed; `select likes_learned_at from trip_summaries limit 1` returns null.
- [ ] **Step 3: Commit** `feat(likes): likes_learned_at column`

### Task 2: Pure `cleanLearnedLikes`

**Files:**
- Modify: `src/lib/preferences/likes-types.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface LearnedLike { category: LearnedCategory; name: string; place: string | null }
  export function cleanLearnedLikes(raw: { category?: string; name?: string; place?: string }[]): LearnedLike[]
  ```
  Trims name and place, cuts name to 40 chars, drops blank names and categories failing `isLikeCategory`, empty place becomes `null`, keeps the first of any `(category, lower(name))` repeat.

- [ ] **Step 1: Write the check script** `<scratchpad>/clean-likes.ts` importing `cleanLearnedLikes` from the repo file by absolute path:
  ```ts
  const out = cleanLearnedLikes([
    { category: "activity", name: " Surf ", place: "Famara" },
    { category: "activity", name: "surf", place: "Caleta" },
    { category: "food", name: "   " },
    { category: "stay", name: "villa" },
    { category: "food", name: "x".repeat(60), place: "" },
  ])
  assert.deepEqual(out, [
    { category: "activity", name: "Surf", place: "Famara" },
    { category: "food", name: "x".repeat(40), place: null },
  ])
  ```
- [ ] **Step 2: Run** `node <scratchpad>/clean-likes.ts`. Expected: fails, `cleanLearnedLikes` not exported.
- [ ] **Step 3: Implement** `LearnedLike` and `cleanLearnedLikes` in `likes-types.ts`.
- [ ] **Step 4: Run** the script again. Expected: exits 0, no output.
- [ ] **Step 5: Commit** `feat(likes): clean learned likes`

### Task 3: `summarize-trip` returns bullets and likes

**Files:**
- Modify: `src/lib/ai/registry.ts` (add tool `record_trip_learning`)
- Modify: `src/lib/ai/agents/summarize-trip.ts`
- Modify: `src/lib/ai/claude.ts` (export the new types alongside `summarizeTrip`)

**Interfaces:**
- Consumes: `LearnedLike`, `cleanLearnedLikes` (Task 2).
- Produces:
  ```ts
  export interface SummarizeTripInput {
    tripName: string
    facts: string
    signals: Partial<Record<LearnedCategory, TasteSignal[]>>
    currentMd: string
    /** Existing like names in the workspace, by category, to reuse. */
    likeNames: Partial<Record<LearnedCategory, string[]>>
  }
  export interface TripLearning { bulletsMd: string; likes: LearnedLike[] }
  export function summarizeTrip(input: SummarizeTripInput): Promise<TripLearning>
  ```

- [ ] **Step 1: Registry tool** `record_trip_learning`, `strict: true`, `additionalProperties: false` throughout, in the style of `propose_trip_ideas`:
  - `bullets` (string): "2 to 4 short markdown bullets on what this trip teaches about the couple as travellers."
  - `likes` (array, required, may be empty) of `{ category: enum ["food","activity","accommodation","transport"], name: string ("short and generic, e.g. 'surf' or 'seafood', not a venue name"), place: string ("the location in this trip it was liked at, e.g. 'Famara'; empty string when unclear") }`.
  - All properties required (strict mode).
- [ ] **Step 2: Agent.** `tools: ["record_trip_learning"]`, `toolChoice: { type: "tool", name: "record_trip_learning" }`, `maxTokens: 2048`. Prompt changes:
  - Signals rendered under one heading per category that has any (`Food:`, `Activities:`, `Places to stay:`, `Getting around:`), lines via `signalToLine`; "- nothing logged" when none at all.
  - An "Their likes so far" block listing `likeNames` per category, with: "When a like you find means the same as one of these, use that exact name."
  - Instruction: "Also list the things they clearly liked on this trip: only ones backed by a rating of 4 or more or by a real booking, never by a plan or wish alone. Return the record_trip_learning tool."
  - `parseOutput`: find the `tool_use` block named `record_trip_learning` (pattern from `trip-idea.ts`); throw `"No trip learning returned"` if absent; return `{ bulletsMd: input.bullets.trim(), likes: cleanLearnedLikes(input.likes) }`.
- [ ] **Step 3: Run** `pnpm lint`. Expected: clean except type errors at the one caller in `trip-summary-actions.ts`, fixed in Task 4 (run `pnpm exec tsc --noEmit` to confirm that is the only error).
- [ ] **Step 4: Commit** together with Task 4 (the build is red between them).

### Task 4: `writeTripLearning` stores likes; old trips relearn once

**Files:**
- Modify: `src/lib/preferences/trip-summary-actions.ts`
- Modify: `src/lib/preferences/trip-summary-queries.ts` (`tripsWithLearning`)

**Interfaces:**
- Consumes: `summarizeTrip`/`TripLearning` (Task 3), `getLikes` (`likes-queries.ts`), `LearnedLike` (Task 2).
- Produces: `writeTripLearning(trip: DatedTrip, workspaceId: string): Promise<void>`; `pastTrips()` returns `{ workspaceId: string | null; trips: DatedTrip[] }` (or the two callers fetch the workspace themselves; builder's choice, keep it short).

- [ ] **Step 1: Signals by category.** Replace the `.flat()` with a `Partial<Record<LearnedCategory, TasteSignal[]>>` built from the four `gatherTripTasteSignals` calls.
- [ ] **Step 2: Like names.** Build `likeNames` from `getLikes(workspaceId)`, grouped by category (names only).
- [ ] **Step 3: Writes, in this order:**
  1. `delete from likes where trip_id = trip.id` (throw on error).
  2. If any likes: insert `{ workspace_id, category, name, place, trip_id }` per like (throw on error).
  3. Upsert `trip_summaries` as today with `summary_md: learning.bulletsMd` and `likes_learned_at: new Date().toISOString()`.
  - No signal: skip the AI call; likes are `[]`, `summary_md` is `""`; steps 1 and 3 still run.
- [ ] **Step 4: Backfill condition.** `tripsWithLearning` adds `.not("likes_learned_at", "is", null)`; update its docstring and `ensureTripSummaries`'s ("every finished trip whose likes haven't been learned"). Fix the "never rewritten here" sentence: a trip is rewritten once more when its likes were never learned.
- [ ] **Step 5: Ask the user to stop `pnpm dev`; run `pnpm lint` and `pnpm build`.** Expected: both clean.
- [ ] **Step 6: Reason the data path** and write it in the PR body: refresh of trip A runs delete `trip_id = A` only, so trip B rows and typed rows (`trip_id` null) are untouched; a deleted like re-learned inserts a fresh row.
- [ ] **Step 7: Commit** `feat(likes): per-trip summary learns likes`

### Task 5: Docs

**Files:**
- Modify: `docs/TODO.md` (slice 2 implemented, in-app checks 4 and 5 pending)
- Modify: `docs/DECISIONS.md` (row: summarize-trip answers through a forced tool so bullets and likes come from one call; old trips relearn once via `likes_learned_at`)
- Modify: memory `project-likes-from-learning.md` after merge

- [ ] **Step 1: Update both docs.**
- [ ] **Step 2: Commit** `docs: likes store slice 2`

## Success criteria

**Verified by Claude**
- Migration runs twice clean (user pastes).
- `cleanLearnedLikes` script passes with the Task 2 values.
- `pnpm lint` and `pnpm build` clean.
- `writeTripLearning` deletes only `trip_id = <this trip>` rows before insert (read in the diff).
- `tripsWithLearning` excludes trips with null `likes_learned_at`.

**Verified by the user in-app**
1. Open /profile once. Within a minute, learned likes appear as chips with trip counts (a repeat activity shows "2 trips").
2. History: each past trip's summary bullets still read as before.
3. Delete a learned like, then refresh that trip's summary in History. The like comes back with its count.
4. Reload /profile again: no second round of AI calls (server log shows no new `summarize-trip` usage lines).
5. Typed likes from slice 1 are still there after the relearn.
