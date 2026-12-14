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
Things the couple said they will do on a trip but has not put on a day yet.
_Avoid_: ideas box, box of ideas, suggestions

**Checker**:
The planner piece that lists what is still open in an itinerary.
_Avoid_: validator, linter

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
