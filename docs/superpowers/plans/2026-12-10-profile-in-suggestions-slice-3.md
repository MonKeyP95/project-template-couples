# Suggestions read the couple profile (slice 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every suggestion prompt reads the couple profile file; home ideas stop reading per-trip category texts and are told to look beyond places already known.

**Architecture:** `buildProfileBlock` appends `buildCoupleProfileMd(loadCoupleFacts(...), stored taste)`, so chat, planner, suggestions, budget, dispatch and home ideas all get it through `buildAssistantContext`. `buildHomeContext` drops `buildLearnedFromTrips` and adds only the "places they already know" line (the file itself already arrives via the profile block, so home ideas don't get it twice).

**Spec:** `docs/superpowers/specs/2026-12-10-couple-profile-learning-design.md` (slice 3)

## Global Constraints
- Branch `feat/profile-in-suggestions` stacked on `feat/couple-profile` (#184).
- No prompt or style change beyond the profile file and the one "look further" line.
- Likes-box category summaries (food, activity in `buildProfileBlock`) stay.

## Review Focus
1. A workspace with no finished trips: the profile block carries no file section (no "Trips: 0").
2. In-trip suggestions (a café in Lisbon on a Lisbon trip) must not be told to avoid the trip's own place: the "don't suggest them" line lives only in the home-idea context.
3. Home ideas get the file once, not twice.

---

### Task 1: Profile block appends the file
**Files:** Modify `src/lib/preferences/couple-profile-queries.ts`, `src/lib/ai/profile-context.ts`, `src/app/profile/learned-box.tsx`
- [ ] `loadCoupleFacts(workspace: { id: string; currency: string })` (narrowed from `CurrentWorkspace`; existing callers still type-check).
- [ ] `getWorkspaceAbout` also selects `currency`. When `facts.tripCount > 0`, push `What the app learned across their finished trips (context; places they've been are known, not a preference to repeat):\n<buildCoupleProfileMd(facts, taste)>`.
- [ ] Box copy back to "The AI reads this before it suggests anything."
- [ ] Lint + tsc. Commit.

### Task 2: Home ideas
**Files:** Modify `src/lib/ai/home-idea-context.ts`
- [ ] Remove `buildLearnedFromTrips`, `tripLearnings`, `RECENT_PAST_TRIPS` (check no other importer), `CATEGORIES`, and the now-unused imports.
- [ ] When there are past trips, add: `Places they already know (see the profile); don't suggest them or the obvious neighbours, look further.`
- [ ] Lint + tsc + build. TODO/DECISIONS. Commit, push, PR on `feat/couple-profile`.

## Success criteria
Verified by Claude: build/lint/tsc clean; `buildHomeContext` no longer references `getTripSummary`/`getCoupleSummary`; the profile block includes the file only when a trip has finished.

Verified by the user in-app:
1. Home trip ideas still feel like today's, and don't offer places you've been or their obvious neighbours.
2. Chat and in-trip suggestions still suggest places in the trip's own destination.
