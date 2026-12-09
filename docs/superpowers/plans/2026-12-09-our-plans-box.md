# "Our plans" box Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Undated guided-walk rows wait in an "Our plans" box and drag onto a day, instead of landing on their place's first day.

**Architecture:** `trip_suggestions` gains kind `own`. `applyPlanEntries` holds undated new rows back and inserts them as `own` rows. The itinerary tab splits suggestions into two boxes; dropping an `own` card skips the AI option lookup and opens the day's event form.

**Tech Stack:** Next.js 16 server actions, Supabase, dnd-kit.

**Spec:** `docs/superpowers/specs/2026-12-09-our-plans-box-design.md`

## Global Constraints

- No test runner exists; each task verifies with `pnpm lint` (and `pnpm build` at the end, with the dev server stopped).
- Migration must be idempotent (drop-then-add constraint); applied by hand in the SQL editor.
- Copy: box header "Our plans", card label "Ours", remove button "Remove".

## Review Focus

1. Generate after Apply must not delete `own` rows (it deletes all suggestions today).
2. An edited existing row (has `serverId`) keeps its day even when the walk row has no day picked.
3. A row typed with empty subject must not become an empty-title card (walk already drops empty rows via `rowEmpty`; confirm undated rows with only a note still get a title — use `subject || category`).
4. Dropping an `own` card on a past day mid-trip is refused (same guard as `startAdd`).
5. Generate's `knownPlans` still includes undated rows, so the AI doesn't re-suggest the hike.

---

### Task 1: Migration — allow kind `own`

**Files:** Create `supabase/migrations/20261209000001_own_suggestions.sql`; Modify `src/lib/trips/suggestion-types.ts:4`

- [ ] Drop-then-add `trip_suggestions_kind_check` with `kind in ('big', 'small', 'own')`.
- [ ] `SuggestionKind = "big" | "small" | "own"`; `kindLabel` in `suggestion-box.tsx` returns "Ours" for `own`.
- [ ] `pnpm lint` clean. Commit.

### Task 2: Server — undated rows become `own` rows

**Files:** Modify `src/lib/ai/itinerary-actions.ts` (`applyPlanEntries`, `draftAndApplyItinerary`)

**Produces:** `applyPlanEntries` unchanged signature.

- [ ] In `applyPlanEntries`, split `input.entries` into `undated` (`!e.day && !e.serverId`) and the rest; both apply paths receive only the rest.
- [ ] After the apply succeeds, `insertOwnPlans(tripId, undated)`: one row each — `kind: "own"`, `category`, `title: subject.trim() || category`, `why: when`, `day_index: null`, `location_id`: the trip location whose name matches `place` (case-insensitive) or null. Skip the insert when `undated` is empty.
- [ ] In `draftAndApplyItinerary`, the replace-delete adds `.neq("kind", "own")`.
- [ ] `pnpm lint` clean. Commit.

### Task 3: UI — two boxes, direct drop for `own`

**Files:** Modify `src/app/trips/[slug]/suggestion-box.tsx`, `src/app/trips/[slug]/itinerary-tab.tsx`

- [ ] `SuggestionBox` takes `title: string` and `hint: string` props; `DismissButton` label is "Remove" for `own`.
- [ ] In the tab, `own` suggestions always go to the box (never on a day); render `<SuggestionBox title="Our plans" …>` for `own` above the AI one.
- [ ] In `startAdd`, after the past-day guard: if `kind === "own"`, call `beginForm(suggestion, dayId, option)` with `{ name: title, location: "", priceCents: null, currency: "", priceUnit: "total", url: "", reviews: "" }` and return.
- [ ] `pnpm lint` clean. Commit.

### Task 4: Wrap-up

- [ ] Ask the user to stop the dev server; `pnpm build` clean.
- [ ] Update `docs/TODO.md` (implemented, unverified in app) and add a `docs/DECISIONS.md` row reversing the 2026-07-31 decision. Update the walk-rows memory.
- [ ] Commit, push branch, open PR.
