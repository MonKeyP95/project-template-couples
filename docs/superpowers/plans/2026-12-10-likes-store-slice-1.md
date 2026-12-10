# Likes store, slice 1 (table + typed likes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `likes` table holds the couple's typed likes, backfilled from `dining_preferences.cuisines/activities`; /profile edits them as chips, and suggestion prompts read them.

**Architecture:** One row per sighting (`trip_id` null = typed). A pure `groupLikes` folds rows into likes with a distinct-trip count; a query returns grouped likes; two server actions add and delete. LikesBox stays a Server Component with plain `<form action>` chips. `buildProfileBlock` and the discover route read likes instead of the two dining arrays. Learned summaries are untouched in this slice.

**Tech Stack:** Next.js 16 Server Components + Server Actions, Supabase (`@supabase/ssr`), Postgres 15+ (`nulls not distinct`).

**Spec:** `docs/superpowers/specs/2026-12-10-likes-store-design.md` (slice 1)

## Global Constraints

- No test framework exists; do not add one. Pure logic is checked with a throwaway Node script in the scratchpad (`node` strips TS types natively on Node 24). Everything else: `pnpm lint`, `pnpm build`.
- `pnpm build` clobbers the dev server's `.next`: ask the user to stop `pnpm dev` before the first build.
- Migrations are pasted by hand into the Supabase SQL editor and must be re-runnable. Local and prod share one database.
- Categories are `LearnedCategory` from `src/lib/preferences/couple-summary-types.ts`: `food | activity | accommodation | transport`.
- `"use client"` files import from `*-types.ts`, never `*-queries.ts`.
- No emojis, sparse comments, short functions.
- Do not touch `couple_summaries`, `summarize-taste`, `LearnedSummary` or `summarize-trip` (slices 2-3).
- Controller does all git; commit after each task.

## Review Focus

1. Adding "Surf" when "surf" exists: no second like, no error surfaced (unique index on `lower(name)`; action swallows only `23505`).
2. Deleting "surf" removes "Surf" rows too but not "surfing" (case-insensitive exact match, LIKE wildcards escaped).
3. A name containing `%` or `_` (e.g. "50%_off") deletes only itself: pinned by the `likePattern` check in Task 2.
4. Blank or whitespace-only name submitted: nothing inserted.
5. Re-running the migration after the user deleted a backfilled like re-adds it from the old arrays. Accepted (arrays are frozen after this slice); note it in DECISIONS.

---

### Task 1: Migration — `likes` table, RLS, typed backfill

**Files:**
- Create: `supabase/migrations/20261210000002_likes.sql`

**Interfaces:**
- Produces: table `public.likes(id, workspace_id, category, name, trip_id, place, created_at)`, unique index `likes_one_per_trip` on `(workspace_id, category, lower(name), trip_id) nulls not distinct`.

- [ ] **Step 1: Write the migration**

Table exactly as in the spec's Data model block. Then:
- `alter table public.likes enable row level security;`
- In one `do $$ ... exception when duplicate_object then null; end $$;` block (style of `20260708000001_learning_layer.sql`): `likes_select`, `likes_insert` (with check), `likes_delete` (using) — all `to authenticated`, `public.is_workspace_member(workspace_id)`. No update policy.
- Backfill, two statements:

```sql
insert into public.likes (workspace_id, category, name)
select workspace_id, 'food', trim(c)
from public.dining_preferences, unnest(cuisines) as c
where trim(c) <> ''
on conflict (workspace_id, category, lower(name), trip_id) do nothing;
```
and the same for `activities` -> `'activity'`.

- [ ] **Step 2: Hand it to the user to apply**

Ask the user to paste the file into the Supabase SQL editor and run it twice. Expected: both runs succeed; `select category, name from likes` lists their cuisines as `food` and activities as `activity`, no duplicates.

- [ ] **Step 3: Commit** — `feat(likes): likes table with typed backfill`

---

### Task 2: Pure grouping and prompt line

**Files:**
- Create: `src/lib/preferences/likes-types.ts`
- Check (not committed): `<scratchpad>/likes-check.ts`

**Interfaces:**
- Consumes: `LearnedCategory` (type-only import).
- Produces:
  - `const LIKE_CATEGORIES: LearnedCategory[]` = `["food","activity","accommodation","transport"]`
  - `const LIKE_LABEL: Record<LearnedCategory,string>` = food "Food they like", activity "Activities they like", accommodation "Places to stay they like", transport "Ways of getting around they like"
  - `interface LikeRow { category: LearnedCategory; name: string; tripId: string | null; tripName: string | null; place: string | null }`
  - `interface Like { category: LearnedCategory; name: string; trips: number; typed: boolean; places: string[] }`
  - `function groupLikes(rows: LikeRow[]): Like[]`
  - `function likesLine(likes: Like[]): string`
  - `function likePattern(name: string): string`
  - `function isLikeCategory(v: string): v is LearnedCategory`

- [ ] **Step 1: Write the check script** (imports `likes-types.ts` by absolute `file:///` URL, uses `node:assert/strict`):

```ts
const rows = [
  { category: "activity", name: "surf", tripId: "A", tripName: "Lanzarote", place: "Famara" },
  { category: "activity", name: "Surf", tripId: "B", tripName: "Bali", place: null },
  { category: "activity", name: "surf", tripId: "A", tripName: "Lanzarote", place: "Famara" },
  { category: "activity", name: "surf", tripId: null, tripName: null, place: null },
  { category: "activity", name: "hiking", tripId: null, tripName: null, place: null },
  { category: "food", name: "surf", tripId: null, tripName: null, place: null },
]
const g = groupLikes(rows)
assert.equal(g.length, 3)                       // category is part of the key
assert.deepEqual(g[0], { category: "activity", name: "surf", trips: 2, typed: true, places: ["Famara", "Bali"] })
assert.equal(likesLine(g.filter(l => l.category === "activity")),
  "surf (2 trips: Famara, Bali), hiking (they said so)")
assert.equal(likePattern("50%_off\\x"), "50\\%\\_off\\\\x")
assert.equal(isLikeCategory("stay"), false)
```

- [ ] **Step 2: Run it, expect failure** — `node <scratchpad>/likes-check.ts` -> module not found.

- [ ] **Step 3: Implement `likes-types.ts`**

- Key = `category + "\u0000" + name.toLowerCase()`. Display name = first row's name in input order (the query orders by `created_at`).
- `trips` = count of distinct non-null `tripId`; `typed` = any row with null `tripId`; `places` = distinct `place ?? tripName` over trip rows, in first-seen order.
- Sort: `trips` desc, then `typed` first, then input order.
- `likesLine`: per like, `trips > 0` -> `` `${name} (${trips} trip${trips === 1 ? "" : "s"}: ${places.join(", ")})` ``, else `` `${name} (they said so)` ``; joined with `", "`. `""` for an empty list.
- `likePattern` escapes `\`, `%`, `_` with a backslash.

- [ ] **Step 4: Run the check, expect no output and exit 0.**

- [ ] **Step 5: `pnpm lint` clean; commit** — `feat(likes): pure grouping and prompt line`

---

### Task 3: Query and actions

**Files:**
- Create: `src/lib/preferences/likes-queries.ts`
- Create: `src/lib/preferences/likes-actions.ts`

**Interfaces:**
- Consumes: Task 2 types and helpers.
- Produces:
  - `getLikes(workspaceId: string): Promise<Like[]>` — selects `category, name, trip_id, place, trips(name)` for the workspace, ordered by `created_at`, maps to `LikeRow`, returns `groupLikes(...)`.
  - `addLike(formData: FormData): Promise<void>` — `"use server"`; fields `category`, `name`. Current workspace via `getCurrentWorkspace()`; `name` trimmed and sliced to 40 (as `parsePreferenceList` does); return when blank or `!isLikeCategory`. Insert `{ workspace_id, category, name }`; throw any error except `code === "23505"`. `revalidatePath("/profile")`.
  - `deleteLike(formData: FormData): Promise<void>` — same fields; `delete().eq("workspace_id").eq("category").ilike("name", likePattern(name))`; throw on error; `revalidatePath("/profile")`.

- [ ] **Step 1: Implement both files.**
- [ ] **Step 2: `pnpm lint` clean.** Data path reasoning: `trips(name)` embeds via the `trip_id` FK; null for typed rows.
- [ ] **Step 3: Commit** — `feat(likes): query and add/delete actions`

---

### Task 4: LikesBox chips

**Files:**
- Create: `src/app/profile/like-chips.tsx`
- Modify: `src/app/profile/likes-box.tsx`
- Modify: `src/lib/preferences/dining-actions.ts`

**Interfaces:**
- Consumes: `getLikes`, `addLike`, `deleteLike`, `Like`.
- Produces: `LikeChips({ category, likes }: { category: LearnedCategory; likes: Like[] })` — Server Component.

- [ ] **Step 1: `LikeChips`**

- A wrapping row of chips. Each chip: the name, then ` · N trips` (`1 trip`) when `trips >= 1`, and a small remove `<form action={deleteLike}>` with hidden `category` and `name` and an `aria-label="Remove {name}"` button showing "×".
- Then `<form action={addLike}>` with hidden `category`, an `Input name="name"` (placeholder per category: food "Add a food (e.g. seafood)", activity "Add an activity (e.g. surf)", accommodation "Add a kind of stay (e.g. small guesthouse)", transport "Add a way to get around (e.g. scooter)"), and an outline `sm` "Add" button.
- Chip style: use the existing muted pill look (`rounded-full border border-border px-3 py-1 text-sm`).

- [ ] **Step 2: LikesBox**

- `const likes = await getLikes(workspaceId)`; filter per category.
- Food: drop the cuisines `Input` and `dining.cuisines` from `foodKey`; render `LikeChips` above the form.
- Activities: replace the activities form with `LikeChips`.
- Accommodation/Transport: render `LikeChips` in both branches (above `LearnedSummary`, or above the "Nothing here yet" text).
- `hint="empty"` only when that category has no likes and no learned summary shown.
- `filled` = number of `LIKE_CATEGORIES` with at least one like.
- Remove `saveActivities` import.

- [ ] **Step 3: dining-actions**

Delete `saveActivities`; drop the `cuisines` key from the `saveFoodPreferences` upsert (so saving food leaves the frozen array alone).

- [ ] **Step 4: `pnpm lint` clean; commit** — `feat(likes): like chips on the profile`

---

### Task 5: Readers

**Files:**
- Modify: `src/lib/ai/profile-context.ts:49-56`
- Modify: `src/app/api/ai/discover/route.ts:58-77`

**Interfaces:**
- Consumes: `getLikes`, `likesLine`, `LIKE_CATEGORIES`, `LIKE_LABEL`.

- [ ] **Step 1: `buildProfileBlock`** — remove the `cuisines` and `activities` pushes; after the dietary line, for each category in `LIKE_CATEGORIES` with likes push `` `${LIKE_LABEL[c]}: ${likesLine(list)}.` ``. Budget and dietary lines stay; the two learned-summary lines stay.
- [ ] **Step 2: discover route** — `const likes = await getLikes(workspace.id)`; `cuisines` = food like names, `activities` = activity like names. `learned` unchanged.
- [ ] **Step 3: Ask the user to stop `pnpm dev`; run `pnpm lint` and `pnpm build`.** Expected: both clean.
- [ ] **Step 4: Commit** — `feat(likes): suggestions read likes`

---

### Task 6: Docs

- [ ] Update `docs/TODO.md`: likes store slice 1 *implemented, unverified in app*; slices 2-3 pending.
- [ ] Append to `docs/DECISIONS.md`: likes are one row per sighting (typed = no trip), strength = distinct trips counted in code; `dining_preferences.cuisines/activities` frozen and unread; re-running the likes migration re-adds deleted backfilled likes (accepted).
- [ ] Commit — `docs: likes store slice 1`

## In-app checks (user)

1. Apply the migration (Task 1, Step 2).
2. /profile -> What we like: your old cuisines appear as Food chips, activities as Activity chips.
3. Add "snorkelling" under Activities; it shows and survives reload. Add "Snorkelling": no second chip.
4. Remove it; gone after reload.
5. The Food form no longer has a cuisines field; saving budget/dietary still works.
6. Your partner sees the same chips.
7. Home trip ideas and a food discover still return sensible suggestions.
