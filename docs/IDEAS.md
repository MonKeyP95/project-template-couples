# IDEAS.md

Differentiating feature ideas — brainstormed, **not committed scope**. These lean into what's uniquely Together's (shared workspace, the learning taste/budget profile, two-modes, dreams → trips) rather than generic travel-app features. Promote an idea to `FEATURES.md` / `PLAN.md` only after it's brainstormed into a real design.

## On-the-road "what now?" concierge

When today falls inside a trip's dates (the existing dates-driven **on-the-road** mode), the assistant flips from planner to concierge. Instead of "help me draft an itinerary," it answers "what should we do *right now*?" — context-aware of weather, time of day, where you are in the itinerary, and closures.

- Example: "It's raining and your museum is closed — here are two indoor picks that match your taste, 8 min away."
- Builds directly on the committed two-modes principle ([[project-two-modes-planning-vs-road]]) and the taste profile.
- Same AI seam (`lib/ai/claude.ts`), different prompt/tools depending on mode.

## The trip journal that writes itself

While on the road, passively assemble a lightweight log from what *actually happened* — expenses imply meals/activities, itinerary implies places visited. Minimal manual entry.

- Post-trip, this becomes the shareable per-trip summary that already feeds the profile ([[project-trip-summary-as-shareable-unit]]).
- Closes the loop: dream → trip → journal → profile → next dream.
- Distinct from a photo-sharing feature; the point is a low-effort record derived from data the app already holds.

## Phone-payment capture into a trip expense inbox

_Brainstormed 2026-11-23, not built._ Tap-to-pay on the road becomes a draft expense without typing it in. Wallets have no public read API (Google Wallet: none; Apple FinanceKit: native app plus Apple entitlement, mostly Apple's own cards), so we capture the payment **signal** on the phone and send it to us.

**Core shape (holds at every stage):**
- One source-agnostic intake endpoint: `{source, raw_text, amount?, currency?, merchant?, occurred_at}` plus a **per-user, write-only, revocable token**. The token identifies who paid.
- **On the road only:** the server keeps an item only if that user has a trip active today (trip-local date). Otherwise it's dropped and never stored, so home spending never reaches the DB.
- Items land in a **"to review" inbox** on the trip, never straight into expenses. One tap confirms. Numbers come from the parser and are never AI-rewritten.
- Deterministic parser (regex per known notification format). Category is suggested from the user's own past merchants. Unparseable text goes into the inbox as raw text for manual entry.
- Receipt photo already exists and stays the universal fallback (cash, chip-and-PIN).

**Build order (decided 2026-11-23):** Stage 1, then Stage 2. Stage 3 only if it ever goes to production.

**Stage 1: us. Google Wallet only, Android only, Samsung Galaxy A34 + A35.** MacroDroid macro "Notification received, app = Google Wallet" sends an HTTP POST. We write the endpoint, parser, inbox table and review UI. No AI and no native app.
- Before building: tap-pay once on each phone and copy the exact Google Wallet notification text (title + body). The parser is written against those real samples, not a guessed format.
- Samsung One UI puts idle apps to sleep. Add MacroDroid to "Never sleeping apps" and set its battery use to Unrestricted, or the macro silently stops firing.
- Samsung Wallet is ignored (the macro filters on the Google Wallet app only).
- Her cards in Google Wallet: a Wise card and a normal credit card. Listen to Google Wallet only, so each tap is one notification and there is nothing to de-duplicate. The Wise app's own notifications are not watched in Stage 1.

**Stage 2: friends and family (mixed phones, banks, currencies).**
- In-app "Connect your phone" screen: generate/revoke token, copy URL, short setup guide. Ship a shareable MacroDroid template.
- iPhone users: iOS Shortcuts **Wallet transaction trigger** (gives merchant + amount on card tap), shared as an iCloud shortcut link. Same endpoint.
- More notification formats/languages. An AI fallback parser for unknown formats becomes reasonable here (tiny cost per call, capped, only on parse failure).
- Group trips already fit: workspace not couple. Each member forwards their own payments and the existing settle-up handles splits.

**Stage 3: production (strangers, app stores).** Phone-wallet signals only. **No bank connections** (no bank alert emails, no open-banking aggregators), by choice (2026-11-23).
- **iOS:** stays on the shared iCloud shortcut. Users create the Wallet-transaction automation themselves (Apple doesn't let automations be shared), about 2 minutes, with some drop-off. No App Store review needed. Apple owns the trigger and could change it.
- **Android:** MacroDroid doesn't scale to strangers, and a separate companion app is still an extra install. Instead, **Together itself becomes the Android app** (2026-11-25): wrap the website in a thin shell (Capacitor or Trusted Web Activity) so the screens stay web and deploy as today, plus one small native Kotlin notification listener that posts to the same intake endpoint. The user grants Notification access, and the listener must filter to watched apps on-device and forward nothing else (state this in a clear disclosure plus privacy policy, and confirm the current Play policy before building). Needs a per-brand battery-optimization guide (Xiaomi/Huawei/Samsung kill listeners). Support Samsung Wallet as a second format.
- **Bank apps (Wise, Revolut):** their own push notifications for card payments are the same kind of signal, not a bank connection, and also cover physical-card, chip-and-PIN and online payments that wallets miss. Add them as watched apps with one parser each. Skip non-purchase notifications (top-ups, exchanges, transfers). Their APIs are not used: Revolut has no personal API (open banking only, ruled out), and Wise's personal token would cover Wise alone.
- **Duplicates:** a bank card inside Google Wallet produces two notifications per tap (wallet + bank app). Merge items with the same amount within a couple of minutes, or watch only one source per card.
- **Known issues (both):** notification format/language can change silently, so track the parse-failure rate and send failures to the inbox as raw text. Pre-tip restaurant amounts need correcting in the inbox. Holds/deposits/refunds need a "dismiss". Non-wallet payments (swipe, online, cash) stay on receipt photo plus manual entry.
- Compliance: financial data is sensitive (GDPR). Minimize what we keep (the drop-when-not-on-trip rule helps), let users delete it, rate-limit the endpoint.

**Decisions to keep the door open now:** the intake payload is source-agnostic, tokens are per user (not per workspace), and the active-trip filter is server-side. Everything after Stage 1 is a new source, not a redesign.

## Code-first itinerary planner (discussed 2026-12-11)

Build the non-AI planner first and keep it as a permanent option; add AI on top and measure what it adds.

- **Code arranges, AI invents.** Code can't know what's good in a place. Content comes from the couple, their history (past trips, likes), or later a data provider (a new provider, its own decision).
- **The itinerary is the one source.** Checker, budget, packing and to-dos are views computed from it.
- **Each piece is a pure function**, so the AI can later call the same functions as tools instead of inventing its own schedule.
- **Measuring the AI:** run the code planner on 2-3 real past trips, list what's still missing; that list is the AI's job.
- **Flow (simplest case, one place):** search online -> answer the walk (days, idea, stay, activities) -> code builds a basic itinerary + basic budget + a box of draggable activities -> the extras below.
- Parked side topic: don't compete with Google search; make capture from it effortless (paste a link, share from the phone).

**Planning extras, in order:**
1. **Checker / "what's still open":** nights with no stay (`stays.ts`), no getting there/back, free days, box ideas with no day, overloaded days. Early it's a to-plan list; later it catches mistakes. Only reliable fields: no time parsing, no reliance on the optional category; no weather (forecasts reach ~16 days).
2. **Budget from the itinerary:** nights x price, activity costs, daily food x days x people; follows plan changes; what-ifs ("+2 nights = +EUR 380"). Numbers stay deterministic.
3. **Auto-place from the box:** pace setting (slots per day), respects location, mixes categories, keeps travel/arrival/departure days light.
4. **To-book list:** needs a "booked" flag on events (schema change).
5. **Checklists from activities** (below).
6. **Memory:** "last time you did X"; start from a past trip's shape. Place ratings could return here (DECISIONS 2026-12-11, ratings parked).

**On the road (later):** today/tomorrow view, weather swap, missed things back to the box, plan vs actual.

**Checklists from activities (decided):**
- Lists are activities or occasions (Surfing, Hiking, Nice dinner, Week away), not trip types; a trip is a mix.
- Ask, don't guess: "what are you doing on this trip?" with the couple's own lists as options. Guessing from event text is a later AI test.
- Pick from inside the trip (walk or packing import, several at once); `/checklists` stays the place to edit lists.
- One template holds both kinds: pack items and to-dos (a `kind` column on `checklist_items`).
- In the trip: pack items go to the packing tab, all to shared; to-dos become notes with reminders relative to the start date ("check the swell, 3 days before").
- Merge by exact name; adding a list again adds only what's missing.
- Saving back to a list is the couple's choice, never an automatic copy.
- Skipped for now: quantities, fuzzy matching, a personal/shared mark per item.

**Checker design (settled 2026-12-14, not built).** Terms in `GLOSSARY.md`.
- One pure function, no AI, computed on render; no storage, no migration.
- A "Still open" list at the top of the Itinerary tab; hidden entirely when nothing is open (no "all set" line).
- Runs on dated trips and dreams (by day number); on a running trip only from today on (`planFloor`).
- v1 rules, in this order:
  1. **Night with no stay.** A night is every day but the last. A stay is an Accommodation-tagged event (`stayFor`); an untagged stay counts as missing and the line says "no stay tagged". Consecutive nights group into one line per place, never across places.
  2. **In Our plans, not on a day.** One line per place, plus one for trip-wide plans.
- Lines name a place only on a trip with 2+ places (DECISIONS 2026-11-20).
- Not flagged: free days (a valid choice) and trip-wide days (no place = trip-wide, not unknown).
- Later rounds: "getting there / back" and "overloaded day" each need a definition first.
- Same slice: code still calls `location_id = null` a "travel day" (`itinerary-types.ts`, `actions.ts`, the location-delete confirm in `itinerary-tab.tsx`); rename to trip-wide.

**Budget from the itinerary design (settled 2026-12-15, not built).** Terms in `GLOSSARY.md` (Budget section).
- The itinerary owns *how many*, budget lines own *how much each*. Events stay price-free (no per-event budget line; DECISIONS 2026-11-08 stands).
- Planning mode only for v1; on the road shows the same numbers, nothing new built. Dated trips and dreams alike (counts come from days, never dates).
- **Lines follow the plan.** A daily line stores a per-unit price; its total = price x the itinerary's count, computed on render by one pure function. Once and "x N" lines stay fixed. Accommodation daily lines count nights; other daily lines count days. Place lines count that place's days; trip-wide lines count the whole trip.
- **Nights by the Night definition:** a place's nights = its days, minus one only for the place holding the trip's last day. Fixes today's drafter, which takes "days - 1" at every place (Ubud days 1-5, Gili 6-8: Ubud has 5 nights, the drafter says 4).
- **Price each:** a line's price is for the whole group by default (how the couple pays); a line marked "price each" multiplies by the trip's travellers (`trip_members`, not workspace members). Who paid is the ledger's business, not the budget's.
- **No price yet**, at the top of the Budget tab (not in the checker): a place with nights but no Accommodation line; a trip with days but no Dining out line; a line marked "no reliable price". Transport waits for the checker's "getting there / back" definition.
- Cost per place: the existing by-place view, now fed by live totals.
- The planned total is never touched (DECISIONS 2026-11-05); the allocated bar shows the gap.
- A paid line that grows keeps its paid part and shows the rest unpaid (5 paid nights, +1 night = EUR 80 still to pay).
- Lines saved before this keep their frozen total until the next save through Edit budget writes per-unit prices. No data migration.
- Schema: a nullable per-unit price column and a "price each" flag on budget lines (DECISIONS 2026-12-15).
- Later rounds: what-if preview ("+2 nights = +EUR 380"); prices from past trips (code, from real expenses). After that: cost per day / per traveller, dream price tag on Home, save-up target.

**Our plans stay after a drop (settled 2026-12-15, not built; after budget from the itinerary).**
- Our plans items stay in the box after being placed and can go on any number of days (surf on days 1, 2, 3); the box shows where each is used ("Surf · day 1, 2, 3"). Today `suggestionSaved` deletes every dropped item.
- AI suggestions still leave the box once placed: a specific pick, rarely repeated.
- An item leaves only on Dismiss.
- The checker's rule 2 becomes "in Our plans, on no day yet".
- Dropping never touches the budget; a repeated paid activity is a "x N" line the couple adds.

**Open:** whether notes are enough for to-dos or a real "before we go" list is needed later.

---

_Parked (from the same brainstorm, not chosen yet): taste reconciliation / "where we overlap", silent voting on dreams, cross-trip fair-split intelligence, couple compatibility matchmaking._
