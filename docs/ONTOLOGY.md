# Ontology

A map of what Together knows about: the travellers, their trips, the places
they go and how they think about travel. These are the objects and the links
between them, and the table behind each one. Borrowed from the idea behind
Palantir's Ontology: one explicit model of the domain that people and agents
share. This is a map, not a new system: every object here is already an
existing table, or is marked as a gap.

## The picture

```
Traveller ──belongs to──> Household ──plans──> Trip ──happens at──> Place
    │                         │                  │                    ^
    │ pays                    │ thinks like      │ has                │ at
    v                         v                  v                    │
 Expense <──────costs────── Mindset          Day ──holds──> Event ────┘
                              ^                                │
                              └──────── learned from ──────────┘
```

## Objects

| Object | What it is | Backed by |
|---|---|---|
| **Household** | The group that travels together: a couple or a family | `workspaces` (description, home_country) |
| **Traveller** | One person in the household, whether or not they have an account | `workspace_people`; the ones with accounts are also in `workspace_members`, which controls permissions |
| **Trip** | A trip: dated, or a dream with numbered days | `trips` (name, country, lat/lng, place_label, dates, trip_profile) |
| **Location** | A stop within a trip, optionally with a date span | `itinerary_locations` (name, pin) |
| **Day** | One day of a trip; a blank row means an empty day | `itinerary_days` |
| **Event** | Something done or planned on a day | `itinerary_days.events` (jsonb `{time, text}`) |
| **Expense** | Money spent | `expenses`, `receipts`, `payment_inbox` |
| **Budget** | Money planned | `trip_budget_items`, `trip_savings_contributions` |
| **Idea** | A trip or day suggestion made before anything is committed | `trip_ideas`, `trip_suggestions` |
| **Mindset** | How the household likes to travel | see below |

## Mindset: how the travellers think

This is the part that matters most. It is what the app learns, so that it
knows what to offer.

| Signal | Meaning | Backed by |
|---|---|---|
| Likes | "We like X" (food, activity, accommodation, transport), one row per trip it was seen on | `likes` |
| Ratings | How a specific event went, 1-5 | `event_ratings` |
| Trip taste | What this one trip taught | `trip_summaries`, `trips.trip_profile` |
| Overall taste | The summary across all trips | `couple_summaries` |
| Who we are | The household's own words | `workspaces.description`, `home_country` |
| Money habits | Planned vs. actual spending by category | computed by `perCategoryRollup` from budget + expenses |
| Answers | Which suggestions were added or dismissed | `trip_suggestions.outcome` |

## Links

- Household **has** Travellers, Trips, Likes, Ideas.
- Trip **has** Locations, Days, Expenses, Budget, Notes.
- Day **is at** a Location (a day with no location is "trip-wide").
- Day **holds** Events.
- Expense **paid by** a Traveller.
- Like / Rating **learned from** a Trip (a like with no trip was typed by hand).
- Idea **became** a Trip (`trip_ideas.trip_id`).

## Shapes

A shape is something several objects have in common. Code and agents that
work with a shape work with every object that has it, so a new object that
has the shape fits in without new code. These four come from what this app
keeps getting wrong or re-deciding, not from a general schema.

### Signal: something that teaches us about the household

The mindset is built only from signals. Today it has seven sources, each read
in its own way; as one shape, an agent reads "the household's signals" once.

| Field | Meaning |
|---|---|
| about | category (food, activity, accommodation, transport) + a name ("ramen", "surf") |
| kind | typed, done, rated, answered, paid |
| strength | how much it counts: distinct trips for a like, the stars for a rating |
| trip | the trip it came from; none = typed by hand |
| who | the household; later, one traveller (gap 4) |

Has it: `likes` (typed, done), `event_ratings` (rated), `trip_suggestions`
outcome (answered), expenses for accommodation and transport (paid).

Rules:
- Signals are facts and are only ever added. Summaries (`trip_summaries`,
  `couple_summaries`) are *derived from* signals and are never signals
  themselves, so a summary can be regenerated and nothing is lost.
- `about.category` is the same list everywhere: likes, ratings, budget
  categories. One list, defined once.
- A dismissed suggestion counts as a signal too. A "no" teaches as much as a
  "yes".

### Placed: something that can be somewhere

| Field | Meaning |
|---|---|
| place | a pin (lat, lng, label) or nothing |

Has it: trip, location, day (through its location), expense, like.

Rules:
- Nothing means trip-wide, never "unknown". Read the nearest pin going up:
  day, then location, then trip.
- Never assume what is reachable from what (Madeira is not Lisbon).
- A place shows only on a trip with 2+ places (DECISIONS 2026-11-20).

### Timed: something that happens on a day of a trip

| Field | Meaning |
|---|---|
| day | a date on a dated trip, a day number on a dream |

Has it: day, event, expense, budget item, note reminder, suggestion.

Rules:
- Always resolve through the trip: dated gives a date, dream gives "Day 3".
  Promoting a dream turns numbers into dates; nothing else changes.
- The mode comes from this shape: today inside the trip's dates means "on the
  road", otherwise "planning". Never a toggle.

### Costed: something with money attached

| Field | Meaning |
|---|---|
| amount | amount + currency, and the amount in the household's home currency |
| category | the same category list as Signal |
| stage | planned, pending, paid |

Has it: budget item (planned), payment inbox row (pending), expense (paid).

Rules:
- Planned and paid are two numbers on purpose. A plan is never overwritten
  by what was spent, and the AI never rewrites a number.
- Pending becomes paid only when a person confirms it (the review list).

## Action contract

Every change goes through an action: a server action today, the same one an
agent calls tomorrow. Each action states the following once, and the UI and
the assistant both use it.

| Part | What it says |
|---|---|
| **Name** | verb + object, in the household's words: "Log an expense" |
| **Inputs** | the typed fields it takes |
| **Allowed when** | conditions checked before anything is written, each with the message the person sees when it fails, written in the app's voice |
| **Changes** | which objects and links it creates, edits or moves |
| **Moves other things?** | if it shifts what someone already planned (a confirm-and-push), a person confirms first. An agent may only propose it |
| **Teaches** | the signal it adds, if any |
| **Mode** | planning, on the road, or both |

Who may run it is not part of the contract: any household member may, and RLS
enforces it underneath, so no action re-checks it.

### What this means for agents

- An agent changes nothing except by calling an action.
- An action that moves other things comes back as a card the household
  accepts or dismisses, never as a silent change. Accept and dismiss are both
  signals.
- The "allowed when" messages go back to the agent too, so it can fix its
  input and try again, or ask the household.

### Example: Log an expense (`logExpense`, `src/lib/trips/actions.ts`)

| Part | Value |
|---|---|
| Inputs | trip, title, amount, currency, category, paid by, day (optional), location (optional) |
| Allowed when | title set ("Title required.") · amount above zero ("Amount must be greater than zero.") · within range ("Amount out of range.") · category set ("Category required.") · payer set ("Payer required.") |
| Changes | one expense on the trip; its home-currency amount is computed, not entered |
| Moves other things? | no, so an agent may call it directly |
| Teaches | a paid signal when the category is accommodation or transport |
| Mode | both; most often on the road |

Today these conditions are written inside the function. Writing them down as
the contract comes first; whether code should share them follows only once a
second action needs the same pattern.

## Gaps

What the model can't express yet:

1. **Place has no identity of its own.** A place is text on a trip
   (`country`, `place_label`), a location (`name`, pin), or a like
   (`likes.place`). Nothing knows that two trips went to the same place, so
   "3x Lanzarote" has to be worked out from strings. This conflicts with
   "trips first, places secondary" (DECISIONS); deciding it is a real choice.
2. **Event is not an object.** Events live in jsonb with no id or category,
   so ratings and likes point at them by text (`event_ratings.event_text`).
3. **Mindset is spread across seven sources.** Each agent assembles its own
   view. The Signal shape is the fix: one read of "the household's signals"
   gives every agent the same picture.
4. **Mindset is per household, not per traveller.** Nothing records that one
   partner loves diving and the other doesn't.
5. **Dining preferences are legacy.** `dining_preferences` cuisines and
   activities were folded into `likes`; budget band, vibe and dietary are
   still there.
