# Phone-Payment Inbox (Stage 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Google Wallet tap-pay on a trip day lands, untouched by the user, in a "to review" list on the trip; Add turns it into an expense, x dismisses it.

**Architecture:** MacroDroid POSTs each Google Wallet notification to a public route handler (`/api/payments`) with a per-user bearer token. The route hashes the token and calls one `security definer` function that finds the owner's running trip and stores the item, or drops it. The review list lives on the trip's Budget tab; a feed card on On the road counts waiting items and links there.

**Tech Stack:** Next.js 16 route handler + server actions, Supabase Postgres (RLS, `security definer` RPC), `@supabase/supabase-js` 2.106, React 19 client components.

**Spec:** `docs/superpowers/specs/2026-12-17-phone-payment-inbox-design.md`

## Global Constraints

- Migrations are pasted by hand into the Supabase SQL editor; every SQL file must be re-runnable (IF NOT EXISTS / DROP-then-CREATE / CREATE OR REPLACE).
- One database for dev and prod.
- No test runner exists; do not add one. Pure functions are checked with a throwaway `node --test` file in the session scratchpad that imports the `.ts` file by absolute path (Node 24 strips types). Such a file must not import `@/` aliases.
- `"use client"` files import types from `*-types.ts`, never `*-queries.ts`.
- No AI anywhere in this feature. Numbers come from the parser and are never rewritten.
- Dates display day-before-month (`en-GB`).
- No emojis; sparse comments; short functions.
- `pnpm build` clobbers the dev server's `.next`: ask the user to stop `pnpm dev` before building.
- Report UI work as "implemented; build and lint clean; unverified in app".

## Review Focus

1. **Same payment sent twice** (MacroDroid retries after a lost reply): two identical items appear. Accepted for Stage 1; the user dismisses the extra. Task 3 records it in DECISIONS.
2. **Non-payment Wallet notifications** (card added, pass updated): stored as raw-text items. Accepted until the parser exists; Task 7 decides whether the parser drops them.
3. **Missing or malformed `Authorization` header / body**: 401 or 400, nothing stored. Task 3 checks both.
4. **Two trips running the same day**: the item goes to the earliest-starting one, the same trip On the road shows. Pinned in the Task 1 SQL (`order by start_date limit 1`).
5. **A payment just after midnight**: the phone's own date decides the trip day, not the server's UTC date. Task 3 takes `local_date` from the body.

---

### Task 1: Schema and capture function

**Files:**
- Create: `supabase/migrations/20261217000001_payment_inbox.sql`

**Interfaces:**
- Produces:
  - table `public.payment_tokens (user_id uuid primary key references auth.users on delete cascade, token_hash text not null unique, created_at timestamptz not null default now())`. One row per user = one active token.
  - table `public.payment_inbox (id uuid pk default gen_random_uuid(), trip_id uuid not null references trips on delete cascade, paid_by uuid not null references auth.users on delete cascade, source text not null, raw_title text not null default '', raw_text text not null default '', amount_cents integer check (amount_cents > 0), currency text check (length(currency) = 3), merchant text, local_date date not null, received_at timestamptz not null default now())`, index on `(trip_id, received_at desc)`.
  - function `public.capture_payment(p_token_hash text, p_source text, p_title text, p_text text, p_local_date date, p_amount_cents integer default null, p_currency text default null, p_merchant text default null) returns text`, returning `'bad_token' | 'no_trip' | 'stored'`.

- [ ] **Step 1: Write the migration**
  - RLS on both tables. `payment_tokens`: select / insert / delete where `user_id = auth.uid()`. `payment_inbox`: select and delete where `public.is_trip_workspace_member(trip_id)`; no insert or update policy (only the function writes).
  - `capture_payment`: `language plpgsql security definer set search_path = public`. Look up `user_id` by `token_hash`; none means `'bad_token'`. Running trip:
    ```sql
    select t.id from trips t
    join workspace_members wm on wm.workspace_id = t.workspace_id
    where wm.user_id = v_user and t.start_date <= p_local_date and t.end_date >= p_local_date
    order by t.start_date limit 1
    ```
    None means `'no_trip'` (nothing stored). Else insert and return `'stored'`.
  - `revoke all on function ... from public; grant execute ... to anon, authenticated;`
  - Header comment: what it is + "Idempotent: safe to paste-and-run multiple times."

- [ ] **Step 2: User pastes it into the SQL editor twice.** Expected: both runs succeed.

- [ ] **Step 3: Verify the function exists and rejects a bad token**
  Run (reads URL and publishable key from `.env.local`):
  `curl -s -X POST "$URL/rest/v1/rpc/capture_payment" -H "apikey: $KEY" -H "Content-Type: application/json" -d '{"p_token_hash":"nope","p_source":"google_wallet","p_title":"t","p_text":"x","p_local_date":"2026-12-17"}'`
  Expected: `"bad_token"`.

- [ ] **Step 4: Commit** `feat: payment inbox schema and capture function`

---

### Task 2: Token on the profile page

**Files:**
- Create: `src/lib/payments/token-actions.ts` (server actions)
- Create: `src/lib/payments/hash-token.ts`
- Create: `src/app/profile/phone-connect-box.tsx` (client)
- Modify: `src/app/profile/page.tsx` (render the box; pass `hasToken`, `createdAt`)

**Interfaces:**
- Produces:
  - `hashToken(token: string): string`: sha256 hex via `node:crypto` (used again in Task 3).
  - `createPaymentToken(): Promise<{ token?: string; error?: string }>`: deletes the user's row, inserts a new one holding the hash of `randomBytes(24).toString("base64url")`, returns the plain token (only time it is ever shown).
  - `revokePaymentToken(): Promise<{ error?: string }>`.
  - `getPaymentTokenCreatedAt(): Promise<string | null>` (in `token-actions.ts` or a small query file).

- [ ] **Step 1: Write `hashToken` and its scratch test** (`hashToken("abc")` === `"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"`). Run `node --test <scratch>/hash-token.test.ts`. Expected: PASS.
- [ ] **Step 2: Write the two actions and the query.**
- [ ] **Step 3: Write `PhoneConnectBox`.** Copy: header "Connect your phone"; the address `${origin}/api/payments`; no token: "Create token"; token exists: "Connected since {dd mon yyyy}" + "Replace token" + "Disconnect". After create, show the token once in a copyable field with "Copy it now. It won't be shown again."
- [ ] **Step 4:** `pnpm lint` and `pnpm exec tsc --noEmit`. Expected: clean.
- [ ] **Step 5: Commit** `feat: per-user payment token on profile`

---

### Task 3: Intake route

**Files:**
- Create: `src/app/api/payments/route.ts`
- Modify: `src/proxy.ts` (add `"/api/payments"` to `PUBLIC_ROUTES`, or MacroDroid is redirected to sign-in)

**Interfaces:**
- Consumes: `hashToken` (Task 2); `capture_payment` (Task 1).
- Produces: `POST /api/payments`, header `Authorization: Bearer <token>`, JSON body `{ "title": string, "text": string, "local_date": "yyyy-mm-dd" }`. Responses: 200 `{ "result": "stored" | "no_trip" }`, 401 `{ "result": "bad_token" }`, 400 for no header, bad JSON or a `local_date` not matching `/^\d{4}-\d{2}-\d{2}$/`.

- [ ] **Step 1: Write the route.** Use a plain `createClient(url, publishableKey)` from `@supabase/supabase-js` (no cookies; the caller is anonymous). `source` is fixed to `"google_wallet"`. Amount, currency and merchant are not sent yet (Task 7).
- [ ] **Step 2:** `pnpm lint` and `pnpm exec tsc --noEmit`. Expected: clean.
- [ ] **Step 3: Verify against the running dev server** (the user starts it; Claude only uses curl):
  - No header: 400. Wrong token: 401.
  - With a token the user creates in Task 2 and pastes in chat (then replaces): `local_date` outside any trip gives `no_trip`; a date inside a trip gives `stored` (the user deletes that test row afterwards via the review list in Task 4, or Claude lists it as a leftover).
- [ ] **Step 4:** Add a DECISIONS row: "Payment intake: duplicates from MacroDroid retries are not de-duplicated in Stage 1; the review list's x handles them."
- [ ] **Step 5: Commit** `feat: payment intake endpoint`

---

### Task 4: Review list on the Budget tab

**Files:**
- Create: `src/lib/payments/inbox-types.ts` (`PaymentItem`)
- Create: `src/lib/payments/inbox-queries.ts`
- Create: `src/lib/payments/inbox-actions.ts`
- Create: `src/app/trips/[slug]/payment-inbox.tsx` (client)
- Modify: `src/app/trips/[slug]/log-expense-row.tsx` (prefill + onSaved)
- Modify: `src/app/trips/[slug]/budget-tab.tsx` (render the block at the top, `id="payments"`)
- Modify: `src/app/trips/[slug]/page.tsx` (fetch items, pass to `BudgetTab`)

**Interfaces:**
- Produces:
  - `interface PaymentItem { id: string; paidBy: string; rawTitle: string; rawText: string; amountCents: number | null; currency: string | null; merchant: string | null; localDate: string; receivedAt: string; suggestedCategory: string | null }`
  - `getPaymentInbox(tripId: string): Promise<PaymentItem[]>`: newest first. `suggestedCategory` = category of the latest non-settlement expense in the same workspace whose `title` equals `merchant` (null when no merchant or no match).
  - `dismissPayment(id: string, tripSlug: string): Promise<{ error?: string }>`: deletes the row, revalidates `/trips/${tripSlug}`.
  - `LogExpenseRow` new optional props: `prefill?: { title: string; amount: string; currency: string; paidBy: string; dayDate: string }` (seeds the state) and `onSaved?: (expenseId: string) => void` (called after a successful save).
  - `<PaymentInbox items tripId tripSlug members locations itineraryDays categories currentPersonId />`

- [ ] **Step 1: Types, query, action.**
- [ ] **Step 2: Extend `LogExpenseRow`.** Existing callers unchanged.
- [ ] **Step 3: Write `PaymentInbox`.** Hidden when `items` is empty. Header "To review · {n}". Row: merchant ?? first line of raw text; amount + currency when known; payer's name from `members`; `{dow} {d} {mon} {HH:mm}` from `localDate` + `receivedAt`; buttons **Add** and **x**. Add expands a `LogExpenseRow` under the row with `prefill` (amount `""` when unknown, currency falling back to the trip's) and `initialCategory = suggestedCategory`; `onSaved` calls `dismissPayment` and closes it. x calls `dismissPayment`.
- [ ] **Step 4: Wire into `page.tsx` and `budget-tab.tsx`.**
- [ ] **Step 5:** `pnpm lint` and `pnpm exec tsc --noEmit`. Expected: clean.
- [ ] **Step 6: Commit** `feat: payment review list on the budget tab`

---

### Task 5: Feed card

**Files:**
- Create: `src/components/payments-card.tsx`
- Modify: `src/components/dispatch-box.tsx` (`DispatchBox` + `CardContext` gain `payments: { count: number; totalLabel: string } | null`; `buildCards` puts the card first when non-null; `pickStart` returns 0 when it is present)
- Modify: `src/app/on-the-road/page.tsx` (fetch with `getPaymentInbox`, pass count + total)

**Interfaces:**
- Consumes: `getPaymentInbox` (Task 4).
- Produces: `<PaymentsCard count totalLabel tripSlug />`: label "Payments", line "{n} to review · {totalLabel}", a link "Review" to `/trips/${tripSlug}#payments`.

- [ ] **Step 1: Write `PaymentsCard`.** `totalLabel` = sum of known amounts in the trip's currency, formatted like other money on the page. Items in other currencies or without an amount: total shows "+ more".
- [ ] **Step 2: Wire into `DispatchBox`** (both the static and the live deck use `buildCards`; the pickStart count includes the new card).
- [ ] **Step 3: Wire into the page.** `payments` is null when there are 0 items, so the feed is unchanged then.
- [ ] **Step 4:** `pnpm lint` and `pnpm exec tsc --noEmit`, then (dev server stopped) `pnpm build`. Expected: all clean.
- [ ] **Step 5: Commit** `feat: payments card in the on-the-road feed`

---

### Task 6: Connect the phones (user, guided)

No code. Walk the user through MacroDroid one screen at a time, by their description or screenshots.

- [ ] **Step 1:** Add to the existing "Wallet sample" macro an **HTTP Request** action: POST, the address from the profile box, header `Authorization: Bearer <token>`, JSON body `{"title": "<notification title>", "text": "<notification text>", "local_date": "<yyyy-mm-dd>"}` built from MacroDroid's magic text. Confirm the date magic text in the app.
- [ ] **Step 2:** Make it wait for a connection when offline (MacroDroid's own option or a "wait until" connectivity step; confirm in the app).
- [ ] **Step 3:** Repeat on the second phone with the partner's own token.
- [ ] **Step 4:** Test with a real tap on a trip day (create a one-day test trip for today if none is running), and once in flight mode.

---

### Task 7: Parser (blocked on samples)

**Files:**
- Create: `src/lib/payments/parse-wallet.ts` (pure, no imports)
- Modify: `src/app/api/payments/route.ts` (call it, pass amount/currency/merchant to `capture_payment`)

**Interfaces:**
- Produces: `parseWalletNotification(title: string, text: string): { amountCents: number; currency: string; merchant: string } | null`

- [ ] **Step 1: Write the scratch test from the real samples.** One `assert.deepStrictEqual` per sample with the exact expected `{ amountCents, currency, merchant }`; one non-payment text expecting `null`. Run it. Expected: FAIL (no module).
- [ ] **Step 2: Implement** with one regex per observed format. Currency as ISO 4217 (map symbols seen in samples, e.g. `€` to `EUR`). Decimal comma and dot both handled if the samples show both.
- [ ] **Step 3: Run the test.** Expected: PASS.
- [ ] **Step 4: Wire into the route;** lint + tsc clean.
- [ ] **Step 5: Docs:** `docs/TODO.md` entry (implemented; in-app checks = spec's user list); `docs/IDEAS.md` Stage 1 line points to the spec.
- [ ] **Step 6: Commit** `feat: parse Google Wallet notifications`
