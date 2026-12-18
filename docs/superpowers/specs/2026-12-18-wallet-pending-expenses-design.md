# Wallet payments as pending expenses — design

Date: 2026-12-18. Status: approved 2026-12-18; build after the 19/12 duplicate check.

## Intent

A Google Wallet payment is a real purchase. It should look and count like
one from the moment it arrives. Approval exists only to catch a mistake
(wrong amount, duplicate) or a purchase unrelated to the trip. Today
payments sit in a small "To review" box that reads like a to-do list, not
like spending.

## Goals

- A Wallet payment becomes an expense on arrival and shows in the ledger as
  a normal row, marked `*` after the amount and tagged "to approve".
- It counts at once everywhere money is added up: spent, breakdown,
  settle-up, pace, home cards, the on-the-road budget card.
- It has no category. Choosing a category is the approval: you cannot
  approve without looking at it.
- x on a pending row means "not this trip" and removes it from every total.

## Non-goals

- Guessing a category from the merchant (deliberately not: the empty
  category is what forces the check).
- Approving from the On the road page; it only shows a count linking to
  the Budget tab.
- Changing how repeats are detected (`notif_id`, migration
  `20261218000002`).

## Anti-goals

- Duplicate Wallet re-posts inflating spent. A repeat must never become an
  expense.
- Two screens showing different spent totals.
- Learning (likes, budget history, AI context) treating an unchecked
  purchase as a fact.

## Constraints

- `expenses.category` is `not null` today; the edit form falls back to a
  default category when the current one is invalid (`ledger-row.tsx:264`),
  which would silently approve.
- Foreign-currency expenses need `home_amount_cents` + `fx_rate` at insert;
  null means "already in the trip's currency". Rates come from
  `getRates` (app code, open.er-api.com); SQL cannot fetch them.
- `capture_payment` runs as `security definer` from an anonymous route;
  the route cannot read the trip itself.
- Every migration re-runnable, applied by hand.

## Approaches

- **A. Pending expense on arrival (chosen by the user).** The payment
  writes an expense row; pending is a state of an expense. Every total
  already reads expenses, so they count it with no extra work. Cost: a
  migration, intake changes, and readers that assume a category.
- **B. Mix payments into the ledger at read time.** No schema change, but
  every total (about six places) must remember to add pending payments;
  missing one gives two different spent totals. Rejected for that reason.

## Design

**Pending = no category.** No new flag: an expense with `category is null`
is pending. Migration drops `not null` on `expenses.category` (the existing
`length(trim(category)) > 0` check still holds for non-null values). Manual
expenses are unaffected: their forms already require a category. *(My call:
a derived state cannot drift from the "choose a category to approve" rule.)*

**Intake.** `capture_payment` keeps storing every post in `payment_inbox`
(repeat detection needs the history). When the post is not a repeat and the
amount parsed, it also inserts an expense: title = merchant (else raw
title), amount, currency, `paid_by` = token owner, `day_date` = local date,
category null, and marks the inbox row `dismissed_at = now()` so it leaves
the review box. Repeats and unreadable amounts stay inbox-only.

**FX.** The route needs the trip's home currency before it can convert.
*(My call)* add a small security-definer function
`payment_trip_currency(p_token_hash, p_local_date)` returning the running
trip's `home_currency` (same trip pick as `capture_payment`). The route
converts with the existing helpers (`getRates`, `inverseRate`,
`toHomeCents`) and passes `p_home_amount_cents` and `p_fx_rate` to
`capture_payment`. No rate available: insert with nulls only when the
currency matches; otherwise leave it inbox-only (shown in the review box).

**Ledger row.** A pending expense draws like any row, with a neutral icon,
`*` after the amount, and a small "to approve" tag on the second line;
duplicates never reach here. Tapping it opens the existing row editor with
the category empty and required; saving with a category approves it. x
deletes the expense (the inbox row stays, so a later re-post is still a
repeat).

**Review box.** `PaymentInbox` stays, now only for payments that did not
become expenses: unreadable amount, no FX rate, and repeats (still tagged
"duplicate", so a wrongly-marked real payment can be added by hand; repeats
are marked, not dropped, per DECISIONS). Its "add" flow is unchanged.

**Readers.** `Expense.category` becomes `string | null`; `tsc` lists every
reader. Rule: anything that adds up money includes pending (breakdown shows
a "To approve" group); anything that learns or feeds AI context skips
pending.

## Decided with the user (2026-12-18)

- Terms: **payment** (what the phone sent), **pending expense** (no
  category yet), **approve** (choose its category). See `GLOSSARY.md`.
- Pending = no category for every source, not only Wallet (a quick expense
  saved without a category is pending too).
- Both partners see pending expenses at once. Later fix if it bothers
  either: show pending only to its payer.
- Settle-up counts pending expenses and shows "N to approve" next to the
  Settle button; it does not block.
- Either partner can approve or delete any pending expense.
- Approval stays on the Budget tab; On the road shows "N to approve"
  linking there.
- x is a plain delete with the "Delete this expense?" prompt, no undo; the
  payment row is kept for repeat detection.
- Pending expenses are never approved automatically, even after the trip
  ends; "N to approve" stays on the Budget tab.

## Left to the builder

- Exact look of the mark and tag (match `ledger-row.tsx` styles).
- Where the "To approve" group sits in the by-category and by-place
  breakdowns.

## Dependency

Build after the 19/12 in-app check that Wallet re-posts are marked
`duplicate` and first copies are not. If that check fails, repeats would
become expenses and inflate totals: fix detection first.

## Success criteria

Verified by Claude:
1. Migration re-runs cleanly twice; a null-category insert succeeds and a
   blank-string one still fails.
2. `capture_payment` with a fresh `notif_id` and parsed amount creates one
   expense with null category and a dismissed inbox row; the same
   `notif_id` again creates no expense.
3. A post with no parsed amount creates no expense and stays visible in
   the review box.
4. Foreign currency: the expense gets `home_amount_cents` and `fx_rate`
   from the route.
5. `pnpm lint` and `tsc --noEmit` clean; learning/AI readers filter out
   null-category expenses.

Verified by the user in-app:
1. A new Wallet payment appears in the ledger as a normal row with `*` and
   "to approve", and spent goes up immediately.
2. Settle-up includes it.
3. Tapping it opens the editor with no category; saving is refused until
   one is picked; after saving, the mark is gone.
4. x on a pending row asks "Delete this expense?", then removes it and
   spent goes down.
7. With a pending expense, settle-up shows "N to approve" next to Settle.
8. On the road shows "N to approve" and the link opens the Budget tab.
5. A Wallet re-post does not add a second row.
6. Phone viewport, light and dark.
