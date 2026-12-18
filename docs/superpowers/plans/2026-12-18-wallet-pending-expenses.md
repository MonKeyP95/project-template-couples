# Wallet Payments as Pending Expenses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Google Wallet payment becomes an expense with no category the moment it arrives; it counts everywhere at once, shows in the ledger marked "to approve", and choosing a category approves it.

**Architecture:** `capture_payment` (security definer SQL) inserts the expense alongside the `payment_inbox` row; the route converts foreign amounts first using a new `payment_trip_currency` lookup. "Pending" is not a column: `expenses.category is null`. `Expense.category` becomes `string | null` and `tsc` drives every reader; money totals keep pending rows, learning/AI readers drop them.

**Tech Stack:** Next.js 16 App Router, TypeScript 5, Supabase Postgres (migrations pasted by hand), Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-12-18-wallet-pending-expenses-design.md`

## Global Constraints

- Do not start until the 19/12 in-app check passes: Wallet re-posts are marked "duplicate", first copies are not.
- Every SQL file re-runnable (`if exists` / `create or replace` / drop-then-create). The user pastes it into the Supabase SQL editor; one shared database for dev and prod.
- No test runner exists. Verification = `pnpm lint`, `pnpm exec tsc --noEmit`, and SQL checks the user pastes. Ask the user to stop `pnpm dev` before any `pnpm build`.
- Terms in UI copy: "to approve" (never "unapproved", "to review" for expenses). Mark is `*` after the amount.
- Dates `en-GB`. No emojis. Sparse comments.
- Commit each task on `feat/wallet-pending-expenses`; controller does all git.

## Review Focus

1. A payment with an empty merchant and empty title: the expense title must fall back to `Wallet payment`; otherwise the `title` check fails and the whole capture errors, losing the payment. (Task 1, check 4.)
2. A Wallet re-post (same `notif_id` within 2 days) must create no second expense, and still show in the review box tagged "duplicate" so a wrongly-marked real payment can be added by hand. (Task 1, check 3.)
3. A foreign-currency payment while the rates API is down must stay in the review box, never become an expense with a null home amount (null means "already home currency" and would count it 1:1). (Task 1, check 5; Task 2.)
4. Opening the editor on a pending expense must not pre-fill a default category: saving untouched would approve it without a choice. (Task 4.)
5. During the deploy window the old route calls `capture_payment` without the new parameters; it must still store payments. (Task 1: new parameters default to null.)

---

### Task 1: Migration — nullable category, trip currency lookup, capture creates the expense

**Files:**
- Create: `supabase/migrations/20261219000001_pending_expenses.sql`

**Interfaces:**
- Produces:
  - `expenses.category` nullable (existing `length(trim(category)) > 0` check kept).
  - `public.payment_trip_currency(p_token_hash text, p_local_date date) returns text` — the running trip's `home_currency`, or null (bad token or no trip). Security definer; same trip pick as `capture_payment` (earliest-starting trip whose dates cover the date). Grant execute to `anon, authenticated`.
  - `public.capture_payment(...)` = today's 10 parameters plus `p_home_amount_cents integer default null`, `p_fx_rate numeric default null`. Returns `'bad_token' | 'no_trip' | 'stored_repeat' | 'stored' | 'stored_expense'`.

- [ ] **Step 1: Write the migration**

  - `alter table public.expenses alter column category drop not null;`
  - Drop both old `capture_payment` signatures (`(text,text,text,text,date,time,integer,text,text)` and the 10-arg one) before `create or replace`, and re-issue `revoke all ... from public` + `grant execute ... to anon, authenticated` for the new 12-arg signature.
  - Body keeps the current token check, trip pick, repeat check and inbox insert. Then, when **not** a repeat and `p_amount_cents > 0` and `p_currency is not null` and (`p_currency = trip.home_currency` or `p_home_amount_cents is not null`):
    - insert into `expenses (trip_id, title, amount_cents, currency, home_amount_cents, fx_rate, paid_by, category, day_date)` with `title = coalesce(nullif(trim(p_merchant), ''), nullif(trim(p_title), ''), 'Wallet payment')`, `category = null`, `day_date = p_local_date`, `home_amount_cents`/`fx_rate` null when same currency;
    - set that inbox row's `dismissed_at = now()` (use `insert ... returning id` into a variable);
    - return `'stored_expense'`.
  - Otherwise return as today (`'stored_repeat'` / `'stored'`).
  - Header comment: why pending = null category (one line, pointing at DECISIONS 2026-12-18).

- [ ] **Step 2: User pastes the file twice into the SQL editor**

Expected: both runs succeed with no error.

- [ ] **Step 3: User runs the checks (give them this block; it rolls back)**

```sql
begin;
-- 1. null category allowed, blank still refused
insert into expenses (trip_id, title, amount_cents, currency, paid_by, category)
select id, 'check', 100, home_currency, created_by, null from trips limit 1;  -- ok
-- (separately) category '' must fail with the length check
rollback;
```

Plus, against the "Payment test" trip with Noam's token hash (`select token_hash from payment_tokens`), each inside `begin; ... rollback;`:
- check 2: fresh `p_notif_id`, `p_amount_cents = 500`, home currency -> returns `stored_expense`; one new `expenses` row with null category; the inbox row has `dismissed_at` set.
- check 3: same call again with the same `p_notif_id` -> `stored_repeat`; no new expense; inbox row visible (`dismissed_at` null, `is_repeat` true).
- check 4: `p_merchant = null, p_title = ''` -> expense titled `Wallet payment`.
- check 5: foreign currency, `p_home_amount_cents = null` -> `stored`; no expense.
- check 6: `p_amount_cents = null` -> `stored`; no expense.

- [ ] **Step 4: Commit** — `feat(db): Wallet payments create pending expenses`

### Task 2: Route converts foreign amounts before capture

**Files:**
- Create: `src/lib/payments/payment-fx.ts`
- Modify: `src/app/api/payments/route.ts` (`capture`)

**Interfaces:**
- Consumes: `payment_trip_currency`, `capture_payment` (Task 1); `getRates` (`lib/fx/get-rates.ts`), `inverseRate`, `toHomeCents` (`lib/fx/convert.ts`).
- Produces: `paymentHomeAmount(amountCents: number, currency: string, homeCurrency: string): Promise<{ homeAmountCents: number | null; fxRate: number | null } | null>` — `{ null, null }` when currencies match; `null` when no rate (caller then sends nulls, and Task 1 keeps it inbox-only). Same math as `resolveHomeAmount` in `lib/trips/actions.ts:245`.

- [ ] **Step 1: Implement `paymentHomeAmount` in `payment-fx.ts`**
- [ ] **Step 2: In `capture`, when the parse has amount and currency, call `payment_trip_currency(hashToken(token), when[1])`; if it returns a currency, call `paymentHomeAmount`; pass `p_home_amount_cents` and `p_fx_rate` (null when unknown) to `capture_payment`.** Keep the temporary debug logging as is.
- [ ] **Step 3: Verify** — `pnpm lint` and `pnpm exec tsc --noEmit` clean.
- [ ] **Step 4: Commit** — `feat(payments): convert foreign Wallet amounts at intake`

### Task 3: `category: string | null` through the readers

**Files:**
- Modify: `src/lib/trips/expense-types.ts`, `src/lib/trips/budget-rollup-types.ts`, then whatever `tsc` lists.
- Modify (learning, skip pending): `src/lib/preferences/trip-summary-queries.ts:26`, `src/lib/trips/budget-history-queries.ts:47`, `src/lib/journal/journal-queries.ts:20`.

**Interfaces:**
- Produces in `expense-types.ts`:
  - `Expense.category: string | null`
  - `PENDING_GROUP = "To approve"` — the breakdown's label for null-category spend.
  - `isPendingExpense(e: { category: string | null; isSettlement: boolean }): boolean` — `!e.isSettlement && e.category === null`.
  - `pendingCount(expenses: Expense[]): number`.
- `ExpenseSpend.category: string | null`; `perCategoryRollup` keys null as `PENDING_GROUP`.

- [ ] **Step 1: Change the types and add the helpers.**
- [ ] **Step 2: Run `pnpm exec tsc --noEmit`; fix each error by the rule: money totals and the ledger keep pending (display `PENDING_GROUP` where a name is needed); learning, profile, journal and AI context drop pending.** Learning queries: add `.not("category", "is", null)`; `getTripJournal`: filter with `!isPendingExpense`. `couple-summary-queries.ts` already filters `eq("category", name)` — no change. `list-queries.ts` (home card spent) keeps pending — no change.
- [ ] **Step 3: Verify** — `pnpm exec tsc --noEmit` and `pnpm lint` clean.
- [ ] **Step 4: Commit** — `feat(budget): pending expenses count in totals, skipped by learning`

### Task 4: Ledger row mark and approve-by-category editor

**Files:**
- Modify: `src/app/trips/[slug]/ledger-row.tsx` (`LedgerRowView` ~87-240, `LedgerRowEditor` ~245)

**Interfaces:**
- Consumes: `isPendingExpense` (Task 3).

- [ ] **Step 1: `LedgerRowView`, pending row:** neutral icon (no category tone), `*` right after the amount, and a `to approve` tag on the second line in the style of the review box's `duplicate` pill (`payment-inbox.tsx`). Delete keeps its existing "Delete this expense?" prompt.
- [ ] **Step 2: `LedgerRowEditor`, pending expense:** category state starts `""` (not `defaultCategory`), the select shows "Choose a category" until one is picked, and `canSubmit` also requires a non-empty category. Approved expenses behave as today.
- [ ] **Step 3: Verify** — `pnpm lint`, `pnpm exec tsc --noEmit` clean.
- [ ] **Step 4: Commit** — `feat(budget): pending ledger rows and approve by choosing a category`

### Task 5: "N to approve" at settle-up and on the road

**Files:**
- Modify: `src/app/trips/[slug]/settle-up-card.tsx` (`SettleUpButtonsProps`), `src/app/trips/[slug]/budget-tab.tsx:429`, `src/app/on-the-road/page.tsx` (near the budget card, ~line 96)

**Interfaces:**
- Consumes: `pendingCount` (Task 3).
- Produces: `SettleUpButtonsProps.pendingCount: number`.

- [ ] **Step 1: `SettleUpButtons` shows `{n} to approve` (muted mono text, like other card notes) beside Settle when `pendingCount > 0`; Settle stays enabled.**
- [ ] **Step 2: On the road shows `{n} to approve` linking to `/trips/${trip.slug}` (the Budget tab is the default tab) when `pendingCount(expenses) > 0`.**
- [ ] **Step 3: Verify** — `pnpm lint`, `pnpm exec tsc --noEmit` clean; then ask the user to stop `pnpm dev` and run `pnpm build`.
- [ ] **Step 4: Update `docs/TODO.md` (implemented, unverified in app, with the in-app checklist below) and commit** — `feat(budget): show pending count at settle-up and on the road`

## In-app checklist (for the user, after merge and migration)

1. A new Wallet payment appears in the ledger as a normal row with `*` and "to approve", and spent goes up immediately.
2. Settle-up includes it and shows "1 to approve" beside Settle.
3. Tapping it opens the editor with no category; Save is disabled until one is picked; after saving, the mark is gone.
4. x on a pending row asks "Delete this expense?", then removes it and spent goes down.
5. A Wallet re-post adds no second row (it appears in the review box as "duplicate").
6. On the road shows "N to approve"; the link opens the Budget tab.
7. Phone viewport, light and dark.
