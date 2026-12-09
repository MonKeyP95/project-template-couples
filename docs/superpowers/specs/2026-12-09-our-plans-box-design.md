# "Our plans" box — undated walk rows wait for a day

## Why
When creating a trip, the couple knows what they want to do ("a nice hike")
before they know when. Today an undated walk row is written onto its place's
first day (the 2026-07-31 "leave it" decision, now reversed by the user), so
day 1 fills with things that aren't day-1 plans.

## What
- An undated row from the guided walk goes to a new **Our plans** box on the
  itinerary instead of onto a day.
- Each card drags onto a day. The drop opens that day's event form prefilled
  with the title and category; saving it adds the event and removes the card.
  No AI option search.
- Separate box on screen from AI **Suggestions**; both work in planning and on
  the road (same past-day rule as suggestions).
- The walk's day picker stays as it is: pick a day and the row goes there.

## Approaches
- **Chosen: shared storage, separate box.** `trip_suggestions` gets a third
  kind, `own`. The itinerary splits the one list into two boxes. Reuses the
  table, RLS, drag, drop and the suggestion form flow.
- Separate table + box: same UI, duplicate drag/drop/RLS. Rejected.
- Hidden "unscheduled" day: breaks every-day-is-a-real-row. Rejected.

## How
- Migration: widen `trip_suggestions_kind_check` to `big | small | own`
  (idempotent drop-then-add).
- `applyPlanEntries`: rows with no `day` and no `serverId` are held back from
  both apply paths and inserted as `own` rows (`title` = subject, `category` =
  row category, `why` = the free "when" note, `location_id` = the named place
  if it exists, `day_index` null). Rows already on a day are untouched.
- `draftAndApplyItinerary`'s "replace previous suggestions" delete skips `own`.
- Itinerary tab: `own` cards render in an "Our plans" box above Suggestions;
  dropping one skips `loadSuggestionOptions` and goes straight to `beginForm`
  with a no-price option, so `suggestionSaved` deletes it and ends the flow.
- Card label "Ours"; the remove button reads "Remove", not "Dismiss".

## Non-goals
- The walk does not read box items back as rows (re-opening the walk won't
  show them; they stay in the box).
- No change to AI suggestions, ranges, or dated rows.
- Undated Accommodation/Transport rows go to the box like any other; no
  special handling.

## Success criteria
Verified by Claude:
1. `pnpm build` and `pnpm lint` clean.
2. Migration re-runs without error; `own` accepted, other kinds unchanged.
3. Data path: an undated, new walk row yields one `trip_suggestions` row
   (`kind='own'`, `day_index` null) and no event; a dated row still yields an
   event on its day and no suggestion row.
4. Generate deletes only `big`/`small` rows.

Verified by the user in-app:
1. New trip, walk with "Nice hike" and no day: day 1 stays empty, the hike sits
   in "Our plans".
2. Drag it onto day 3: the day's form opens prefilled; save; the event is on
   day 3 and the card is gone.
3. A row with a day picked still lands on that day.
4. Pressing Generate keeps "Our plans" cards; AI ideas appear in Suggestions.
5. Mid-trip: can't drop a card on a past day.
6. Phone viewport: both boxes readable, drag works.
