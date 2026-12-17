# Phone-payment capture, Stage 1: design

_2026-12-17. Builds Stage 1 of "Phone-payment capture into a trip expense inbox" (`docs/IDEAS.md`)._

## Intent

On a trip we pay all day with Google Wallet and don't want to type expenses in. Each tap-to-pay should land in the app by itself, and in the evening or a few days later we sit down and approve the waiting payments in one go. Nothing becomes an expense until one of us approves it.

Who: the two of us, Samsung Galaxy A34 + A35, Google Wallet only.

## Goals

- A Google Wallet tap-pay on a trip day appears in the trip's review list with no action on the phone.
- The list shows who paid, amount, currency, merchant and when.
- **Add** turns an item into a normal expense through the existing expense form, prefilled. **x** dismisses it.
- During the trip a feed card says how many are waiting. After the trip the Budget tab still shows them.

## Non-goals

- Other wallets, iPhone, bank apps, other people's phones (Stage 2+).
- Real phone push notifications (later idea).
- An AI parser. Numbers come from a deterministic parser and are never AI-rewritten.
- Payments not made by Google Wallet tap (physical card, online, cash): those stay on manual entry and the receipt photo.

## Anti-goals

- Home spending reaching the database. A payment with no running trip is dropped and never stored.
- A payment becoming an expense without a person approving it.
- Payments showing up in Notes (decided: feed + Budget tab only).

## How it works

```
tap to pay -> Google Wallet notification -> MacroDroid (Notification Received,
app = Wallet) -> HTTP POST with the phone's token -> intake endpoint
-> running trip today?  no: drop.  yes: parse, store as waiting item
-> feed card / Budget tab block -> review list -> Add (expense) or x (gone)
```

### Phone (MacroDroid, one macro per phone)
- Trigger: Notification Received, app = Google Wallet, any content.
- Action: HTTP Request, POST to the intake endpoint with the token, the notification title and text, and the phone's local date/time.
- No signal: the macro waits for a connection before sending. Tested with flight mode.
- Samsung: MacroDroid in "Never sleeping apps", battery Unrestricted.

### Intake (server)
- One endpoint, source-agnostic payload: `{source, title, text, occurred_at}` plus the token. Stage 1 always sends `source = "google_wallet"`.
- The token is per user, write-only and revocable. It says who paid. Stored hashed.
- Running trip = a trip of the token owner's workspace whose dates contain the phone's local date, picked by the same rule the On the road page uses. None: return OK and store nothing.
- Parse the title and text into amount, currency and merchant. On a parse failure, store the item with only the raw text, for manual entry.

### Storage
- `payment_tokens`: user, token hash, created. One active token per user. Revoking deletes it.
- `payment_inbox`: trip, payer (user), source, raw title + text, amount_cents / currency / merchant (all nullable), occurred_at, created_at. RLS: readable and deletable by members of the trip's workspace, the same rule as `expenses`.
- Add and dismiss both delete the inbox row. The expense is the lasting record; a dismissed payment is not kept.

### Review UI
- **Feed card** (`DispatchBox`, On the road page): "Payments · N to review · total" with a **Review** button. Shown only when N > 0; when shown, the feed opens on it.
- **Budget tab block**: the same "N to review" with **Review**, shown whenever the trip has waiting items.
- **Review list** (one component, opened from both): one row per item, newest first: merchant (or raw text), amount + currency, payer, day + time, **Add**, **x**.
- **Add** opens the existing expense form prefilled: title = merchant, amount, currency, paid by = payer, day = the payment's date, category suggested from the latest expense in the workspace with the same title (else empty). Saving creates the expense and removes the item.
- **Token spot** on `/profile`: "Connect your phone": show the address, generate a token (shown once), replace / revoke.

## Approaches considered

| Choice | Picked | Why not the others |
|---|---|---|
| What listens on the phone | **MacroDroid** (free, ads, 5 macros) | Tasker/Automate: same trade, fiddlier. Together as an Android app with its own listener: right for production (DECISIONS 2026-11-25), far too much for two phones. Manual entry: defeats the point. |
| Where payments wait | **Server inbox** | The offline outbox lives in Together's browser storage; MacroDroid is another app and cannot write there. A server inbox also shows on both phones. |
| Where we're told | **Feed card + Budget tab** | Notes reminders: would mean fake notes or teaching Notes about payments, and duplicates the feed on the same page. Push notifications: a separate feature. |

## Decided by the user

- Stage 1 = Google Wallet only, Android, our two Samsungs, via MacroDroid.
- Approve later in one sitting, not at the moment of paying.
- Told via the feed during the trip and the Budget tab after it. Not in Notes.

## Calls made by Claude (check these)

- Endpoint writes through one `security definer` database function that checks the token, so no service-role key is added to the app.
- The phone sends its own local date; the server uses it to find the running trip (the server has no device timezone for a MacroDroid request).
- Add and dismiss both delete the inbox row.
- The Budget tab block shows whenever items wait, not only after the trip (simpler, and harmless during it).
- Category suggestion = latest same-title expense in the workspace.

## Waiting on

- **Real notification samples from both phones.** The parser is written against them, never a guessed format. Everything else can be built before they arrive; parse-failure items show raw text until then.

## Left to the builder

- Exact endpoint path and request shape MacroDroid sends.
- Token format and length.
- Card and list styling within `docs/DESIGN.md`.

## Success criteria

**Verified by Claude**
1. `pnpm build`, `pnpm lint` and `tsc --noEmit` are clean.
2. The migration runs twice in the SQL editor without error.
3. The parser returns amount, currency and merchant for every real sample, and `null` for a non-payment text.
4. A POST with an unknown token stores nothing and returns an error.
5. A POST with a valid token on a day with no running trip stores nothing.
6. A POST with a valid token on a trip day stores one row with the right trip and payer.
7. Under RLS, a member of another workspace cannot read or delete the row.

**Verified by the user in-app**
1. A real Google Wallet tap on a trip day shows up in the feed card within a minute, on both phones.
2. A tap on a non-trip day never shows up anywhere.
3. With nothing waiting, the feed looks as it does today.
4. Review → Add opens the expense form prefilled; saving adds the expense and the item leaves the list.
5. Review → x removes the item.
6. After the trip's last day, waiting items still show on the Budget tab.
7. Payment in flight mode, then signal back: the item arrives.
8. Each phone's payments show the right payer.
9. Phone viewport, light and dark.
