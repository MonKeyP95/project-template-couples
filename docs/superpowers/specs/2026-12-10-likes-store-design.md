# Structured likes store - design

2026-12-10. Status: slices 1-3 implemented.

## Intent

"What we like" on /profile becomes a list of separate likes instead of four AI
texts plus typed tag fields. Each like has a category, a name and the places
it came from, and it is either typed by the couple or learned from a finished
trip. The app's suggestions read likes as data. Learning has one path: the
per-trip summary call that already runs once per finished trip also emits the
trip's likes. The four `summarize-taste` calls go away.

Why: one learning path instead of five LLM calls, and likes become data every
suggestion can read, with cross-trip strength ("surf, 3 trips") counted in
code rather than written as prose by an AI. Collecting the data matters more
than showing it (see the memory note "Learning is for the app, not the page").

## Goals

- One `likes` table: typed and learned likes, with places.
- A like's strength is the number of distinct trips it was learned on, counted
  in code. No rating average and no booking count.
- `summarize-trip` emits likes in the same call that writes the trip summary.
- Suggestions (`buildProfileBlock`, discover) read likes, not `couple_summaries`
  and not `dining_preferences.cuisines/activities`.
- `summarize-taste`, the per-category refresh, and `LearnedSummary` are removed.

## Non-goals

- Ranking or retrieving similar trips (the retrieval harness).
- Changing how suggestions suggest. They read better data; the prompts stay
  the same.
- Budget band, dietary and vibe tags. They stay on `dining_preferences` as
  settings, because they are constraints, not likes.
- A "not us" or dismissed state (decided: a deleted learned like comes back
  when a later trip learns it again).

## Anti-goals

- Patterns narrowing suggestions. "Lanzarote, 3 trips" is context, not a
  request to repeat it. Keep the existing "places they've been are known, not
  a preference to repeat" framing.
- Near-duplicate likes ("surf" / "surfing") splitting one like's count.

## Approaches

- **A. One row per like, places in a `text[]`.** Can't count trips reliably:
  two visits to the same place look like one, and deleting a trip leaves its
  place behind. Rejected.
- **B. `likes` + `like_trips(like_id, trip_id)`.** Clean relational model,
  but two tables, and every learned write is a find-or-create then a link.
- **C. One table, one row per sighting.** (Chosen.) Smallest model that still
  counts trips correctly: no join, no find-or-create, and a deleted trip
  removes its rows through the cascade. Cost: the name repeats on every row,
  so a rename touches several rows.

## Data model (approach C)

```sql
create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category text not null check (category in ('food','activity','accommodation','transport')),
  name text not null check (length(trim(name)) > 0),
  trip_id uuid references public.trips(id) on delete cascade,  -- null = typed
  place text,                                                  -- optional, learned only
  created_at timestamptz not null default now()
);
create unique index if not exists likes_one_per_trip
  on public.likes (workspace_id, category, lower(name), trip_id) nulls not distinct;
```

- **A typed like** is one row with `trip_id` null. There is no separate
  `source` column: "typed" means a row with no trip.
- **A learned like** has one row per trip it was learned on, plus an optional
  `place` (a location name the AI saw in the trip, e.g. "Famara").
- **The grouping key** is `(category, lower(name))`. The display name is the
  earliest row's `name`.
- **A displayed like** shows its name, whether it was typed, its trip count
  (distinct non-null `trip_id`s) and its places (distinct `place`s, falling
  back to the trip name when `place` is null).
- **Categories** reuse `LearnedCategory` (`accommodation`, not `stay`), so
  there is no parallel type.
- **RLS:** select/insert/delete for members via `is_workspace_member`; no
  update (see Rename below). Idempotent, written in the style of the
  existing migrations.
- **`trip_summaries.likes_learned_at timestamptz`** marks trips whose likes
  have been emitted (see Backfill).

## Behaviour

- **Add a typed like:** insert with `trip_id` null. A clash on the unique
  index does nothing.
- **Delete a like:** delete every row in the workspace with that category and
  `lower(name)`, typed and learned. A later trip that learns it again adds a
  row, which is the decided behaviour.
- **Rename:** out of scope. Delete it and add it again.
- **Learning a trip** (inside `writeTripLearning`):
  - The call gets the existing like names for the workspace, grouped by
    category, and is told to reuse an existing name when it means the same
    thing.
  - It returns `{ bullets, likes: [{ category, name, place? }] }` through a
    tool, like `trip-idea` does.
  - The code deletes that trip's like rows, inserts the new ones, and writes
    the summary and `likes_learned_at`.
  - Refreshing a trip therefore replaces its likes and never double-counts.
  - Consequence: refreshing a trip can bring back a like the couple deleted.
    This is consistent with the decision above and accepted.
- **Which signals feed it:** the same ones `summarize-trip` reads today
  (rated, planned, wanted, used). Every thing they did on the finished trip
  is a like: planned, booked or rated, whatever the rating (a rating judges
  the place, not the activity: a bad surf spot still means they surf).
  Only-wanted is left out, which keeps "wanted" from turning into "liked". (Changed
  2026-12-10 from "rated 4+ or booked": the couple wants every activity they
  did, not only rated ones.)

## Backfill

- **Typed:** one SQL migration copies `dining_preferences.cuisines` into food
  likes and `activities` into activity likes, as rows with `trip_id` null and
  `on conflict do nothing`. The columns stay but nothing reads them any more.
  Dropping them is a later cleanup, because the database is shared with prod.
- **Learned:** `ensureTripSummaries` changes from "trips with no summary" to
  "trips with no summary, or with a null `likes_learned_at`". On the first
  profile visit after slice 2 ships, every finished trip is relearned once.
  That is one Haiku call per trip, run once.
- **The existing `couple_summaries` text** is not migrated; it is regenerated
  from the trips.

## Readers

- **`buildProfileBlock`:**
  - Replaces the dining `cuisines`/`activities` lines and the two "Learned
    about their ... taste" lines with one line per category, e.g.
    `Activities they like: surf (3 trips: Lanzarote, Bali), hiking (they said so).`
  - Likes are ordered by trip count, then by whether they were typed.
  - Accommodation and transport likes are now included too, since they come
    from the same table.
  - Planning and on-the-road both read this block, so both modes get it
    without any mode-specific code.
- **Discover route:** the `getCoupleSummary(learnedCategory)` read becomes the
  likes for that category, rendered the same way.
- **`/profile` LikesBox:**
  - Each category shows its likes as chips: the name plus "N trips" when
    N >= 1, with a remove button and an add input.
  - Food keeps the budget, dietary and vibe form; its cuisines input goes.
  - The "N of 4" status counts categories that have at least one like.

## Removed

`summarize-taste.ts` (moving `signalToLine` into `summarize-trip.ts`),
`couple-summary-actions.ts`, `learned-summary.tsx`, the `getCoupleSummary`
reads, and the staleness helpers in `couple-summary-types.ts` once nothing
uses them. `couple_summaries` is left in the database and no longer read.

## Slices

1. **Table and typed likes.** Migration (table, RLS, typed backfill), query
   and actions, LikesBox chips. `buildProfileBlock` and discover read likes.
   The learned summaries are still shown and read at this point.
2. **Per-trip call emits likes.** Tool output, existing names passed in,
   `likes_learned_at`, the backfill condition in `ensureTripSummaries`.
3. **Drop summarize-taste.** Remove the learned summaries from readers and the
   profile, and delete the dead code.

## Left to the builder

The exact chip markup, query and module names, the tool's JSON schema
wording, and how the prompt phrases "reuse an existing name".

## Success criteria

**Verified by Claude**

- `pnpm build` and `pnpm lint` are clean after each slice.
- The migration runs twice without error. After it runs, a workspace with
  `cuisines = {seafood}` has exactly one food like "seafood" with
  `trip_id` null.
- Inserting "Surf" for the same trip twice violates the unique index. "surf"
  typed and "surf" learned on two trips are 3 rows, grouped as one like with
  a trip count of 2 that is shown as typed.
- The grouping function, given rows for surf (trip A, trip B, trip A again,
  typed), returns `{ name: "surf", trips: 2, typed: true }`.
- `writeTripLearning` deletes and reinserts only that trip's like rows: other
  trips' rows and typed rows are untouched.
- Deleting a like removes all of its rows, and a later `writeTripLearning`
  that emits it inserts a new row.
- After slice 3, nothing under `src/` imports `summarizeTaste`,
  `getCoupleSummary` or `LearnedSummary`.

**Verified by the user in-app**

1. /profile → What we like: cuisines and activities you had typed appear as
   chips.
2. Add "snorkelling" under Activities. It appears, and survives a reload.
3. Remove it. It is gone after a reload.
4. After slice 2: open /profile once. Within a minute, learned likes appear
   with trip counts (e.g. a repeat activity shows "2 trips").
5. Delete a learned like, then refresh that trip's summary in History. The
   like comes back with its count.
6. Home trip ideas still read as fresh suggestions and don't push repeat
   destinations.
7. Both partners see the same likes.
