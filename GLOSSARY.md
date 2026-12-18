# Together

Words for planning a shared trip. The itinerary is the trip's one source; the planner reads and arranges it.

## Planning

**Walk**:
The guided question flow that collects a plan step by step (the itinerary walk, the budget walk).
_Avoid_: planner, wizard, stepper

**Planner**:
The code that arranges and checks an itinerary, without AI. It never invents content.
_Avoid_: itinerary planner (for the walk or the AI)

**Itinerary agent**:
The AI that drafts itinerary content the couple has not supplied.
_Avoid_: planner, generator

**Our plans**:
Things the couple wants to do on a trip. Each can go on any number of days and stays until the couple removes it.
_Avoid_: ideas box, box of ideas, suggestions

**Checker**:
The planner piece that lists what is still open in an itinerary.
_Avoid_: validator, linter

**Traveller**:
A person going on a given trip. Not every member of the workspace travels on every trip.
_Avoid_: member (for who is on the trip), people

## Budget

**Planned total**:
The couple's own figure for what the trip should cost. Nothing but the couple changes it.
_Avoid_: budget (alone), sum of lines

**Budget line**:
One expected cost on a trip, priced once, per day, per night, or a number of times.
_Avoid_: item, budget item

**Price each**:
A budget line price that counts once per traveller. Without it, a price is for the whole group, however it is paid.
_Avoid_: per person, per couple

**No price yet**:
A part of the plan the budget has no line for: nights at a place with no stay line, days with no food line, or a line whose price is unknown.
_Avoid_: missing line, gap

**Payment**:
What a phone sent about a purchase. Raw, not money yet; it becomes a pending expense or stays for review.
_Avoid_: inbox item, transaction

**Pending expense**:
An expense with no category yet. It is real spend and counts everywhere money is added up; nothing learns from it until it is approved.
_Avoid_: unapproved, to review, draft expense

**Approve**:
Choose a pending expense's category. The only way an expense stops being pending.
_Avoid_: confirm (that is for exchange rates), accept

## Days

**Travel day**:
The first day at a location, spent arriving there ("Travel to X"). It belongs to the location it arrives at.
_Avoid_: transit day, location-less day

**Night**:
The night after a trip day. Every day but the last has one, so a 7-day trip has 6 nights.

**Stay**:
Where the couple sleeps on a night, as given by an event tagged Accommodation.
_Avoid_: hotel, lodging, accommodation (for the place itself)

**Free day**:
A day with nothing planned. A normal, valid choice, never a gap to fill.
_Avoid_: empty day, gap

**Trip-wide day**:
A day that belongs to the whole trip rather than one place. On a trip with fewer than two places, every day is trip-wide.
_Avoid_: travel day, transit day, unfiled day
