# Couple profile learning — every trip teaches the app

## Intent
"What we've learned" exists so the app knows what to offer the couple. Showing
it is nice but secondary. Every trip teaches the app something, and patterns
across trips matter (Lanzarote three times). The first priority is collecting
that knowledge reliably.

The knowledge must **not narrow suggestions**. Lanzarote x3 means "they know
the Canaries; look further", not "offer the Canaries". The couple likes today's
suggestions: their prompts and style stay; only what they read improves.

## Goals
- Every finished trip gets a small summary, written automatically, refreshable
  later (things get added or fixed after the trip).
- One short couple-profile file the AI reads before suggesting: facts counted
  from all trips plus a few AI taste lines. Bounded size, whatever the trip count.
- New AI text is saved immediately; "discard" brings back the previous text.
- One AI call per trip instead of four.

## Non-goals
- Ranking/retrieving similar trips (only worth it at ~20+ trips; noted as the
  long-term plan in memory "assistant retrieval harness").
- Changing suggestion prompts or style.
- The four general category summaries in the Likes box (food, activity, stay,
  transport) and the discover route that reads them: untouched here.
- Budget advice. Facts may include money; no advice is generated.

## Anti-goals
- A profile that steers suggestions toward places like the ones already visited.
- Facts written by AI (it can miscount or drop "x3").
- Copying trip data into new tables; raw data stays in the trip.

## Constraints
- No scheduler exists: "automatic" = the first time Home or Profile is opened
  after a trip's end date.
- Deleting a trip removes it from the profile (live aggregation; same choice as
  budget history, 2026-07-14).
- Migrations are pasted by hand and must be re-runnable.

## Approaches (picked: A)
- **A. Reuse `trip_summaries` / `couple_summaries`, count facts live.** One
  `trip_summaries` row per trip (category `trip`) holds the AI lines; one
  `couple_summaries` row (category `profile`) holds the couple's AI taste
  lines. Facts are pure functions over existing trip data, computed on read.
- B. New tables storing facts as columns: migration plus a second copy of the
  numbers that goes stale on edits.
- C. One AI-written markdown blob per trip including facts: simplest, but the AI
  can miscount the facts that matter most.

## Design

### Slice 1 — the per-trip summary
- **Facts** (pure, `tripFacts`): place names, month(s), length in days, events
  per day (pace), event categories, events rated 4-5 with their text, spend per
  day and per category in home currency, accommodation per night. From
  `trips`, `itinerary_locations`, `itinerary_days` events, `expenses`.
- **AI lines** (new agent descriptor `summarize-trip`, one call per trip): reads
  the trip's facts plus every signal `gatherTripTasteSignals` gives for all four
  categories, and writes 2-4 short lines on taste and lessons. Stored in
  `trip_summaries` with `category = 'trip'`.
- **Migration:** `trip_summaries.previous_md text` (nullable) and the same on
  `couple_summaries`. Every AI write moves the current text to `previous_md`.
- **Auto:** a server action `ensureTripSummaries()` writes the summary for every
  past trip with no `trip` row. Called from a client effect on /home and
  /profile. A row that exists, even empty, is never auto-written again.
- **Refresh / discard:** per trip in Profile > History. Refresh rewrites (moving
  the old text to `previous_md`). Discard swaps `previous_md` back in (empty if
  there was none). Hand edits save on blur.
- **History** shows, per trip, the facts line plus the AI lines, replacing the
  four category blocks. The old per-category `trip_summaries` rows are left in
  the database, unread.

### Slice 2 — the couple profile file
- **Facts** (pure, `coupleFacts` over every past trip's `tripFacts`): places
  with visit counts, months travelled, typical length, typical pace, typical
  spend per day and stay per night, top-rated things.
- **AI lines:** `couple_summaries` row `profile`, written from all trips' AI
  lines (summary of summaries), rewritten whenever a trip summary is written or
  refreshed. 3-6 lines. Refresh/discard like slice 1.
- **The file** (`buildCoupleProfileMd`): facts section then taste section, as
  markdown, shown read-only (facts) and editable (taste) in a new Profile box.

### Slice 3 — suggestions read the file
- `buildLearnedFromTrips` (home ideas, last 5 trips) is replaced by the couple
  profile file, with the line: "Places they already know; don't suggest them or
  the obvious neighbours, look further."
- `buildProfileBlock` (chat, planner, suggestions) appends the same file.
- No prompt or style change otherwise.

## Calls made in the design (check these)
- Summaries are written regardless of AI mode (decided by the user 2026-12-10:
  collecting the data is the point; one small call per finished trip).
- Only past trips (end date passed) get a summary; dreams and undated trips don't.
- A trip with no signals and no expenses gets a facts-only row and no AI call.
- First run on existing trips: all past trips are written in one go, and the
  couple profile's AI lines are rewritten once after the batch, not per trip.
- Places are counted by location name (case-insensitive); a trip with no
  locations counts under its trip name. Countries are counted too.
- Money across trips uses the workspace currency, the way Budget history
  already does; trips without conversions are left out of the averages.

## Left to the builder
- Exact markdown wording and line order of the file.
- How `tripFacts` derives months for multi-month trips.
- Whether summaries for several trips are written in sequence or in parallel.

## Success criteria
Verified by Claude (per slice):
1. `pnpm build`, `pnpm lint`, `tsc` clean.
2. `tripFacts` / `coupleFacts` return the expected values for a hand-built trip
   (checked with a small Node script, since there is no test runner).
3. `ensureTripSummaries` writes only for past trips with no `trip` row; a second
   call writes nothing.
4. Refresh moves the old text to `previous_md`; discard restores it.
5. Slice 3: the home-idea prompt contains the profile file and no longer the
   per-trip category texts.

Verified by the user in-app:
1. After a trip ends, opening Home or Profile produces its summary once.
2. History shows one summary per trip (facts + a few lines); refresh rewrites
   it; discard brings the previous one back.
3. The profile box lists places with counts (Lanzarote x3) and a few taste lines.
4. Home trip ideas still feel like today's, and don't offer places you've been.
