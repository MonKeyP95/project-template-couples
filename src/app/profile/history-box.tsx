import { BoxCard, BoxSection } from "@/components/collapsible-box"
import { ShareTripDialog } from "@/components/share-trip-dialog"
import { formatDateRange } from "@/app/home/trip-cards"
import { factsLine, tripFacts } from "@/lib/preferences/trip-facts"
import { getTripLearning, loadFactsInput } from "@/lib/preferences/trip-summary-queries"
import { getProfileBudgetData } from "@/lib/trips/budget-history-queries"
import { getTripJournal } from "@/lib/journal/journal-queries"
import { getTripShareState } from "@/lib/trips/shared-trip-queries"
import type { TripBuckets } from "@/lib/trips/list-queries"
import type { CurrentWorkspace } from "@/lib/workspace/queries"
import { BudgetHistory } from "./budget-history"
import { ProfileBox } from "./profile-box"
import { TripBudget } from "./trip-budget"
import { TripJournal } from "./trip-journal"
import { TripLearning } from "./trip-learning"

/** Every started trip: what was learned, the journal, the spend, and sharing. */
export async function HistoryBox({
  workspace,
  buckets,
}: {
  workspace: CurrentWorkspace
  buckets: TripBuckets
}) {
  const startedTrips = [...buckets.now, ...buckets.past]
  const pastTripIds = new Set(buckets.past.map((t) => t.id))
  const memberIds = workspace.members.map((m) => m.user_id)
  const memberNames = Object.fromEntries(
    workspace.members.map((m) => [m.user_id, m.display_name]),
  )
  const journals = await Promise.all(
    startedTrips.map(async (trip) => ({
      tripId: trip.id,
      record: await getTripJournal(trip.id, memberIds),
    })),
  )
  const journalByTrip = new Map(
    journals.filter((j) => !j.record.isEmpty).map((j) => [j.tripId, j.record]),
  )
  const learnings = await Promise.all(
    buckets.past.flatMap(({ startDate, endDate, ...trip }) =>
      startDate && endDate
        ? [
            (async () => ({
              tripId: trip.id,
              facts: factsLine(
                tripFacts(await loadFactsInput({ ...trip, startDate, endDate })),
              ),
              stored: await getTripLearning(trip.id),
            }))(),
          ]
        : [],
    ),
  )
  const learningByTrip = new Map(learnings.map((l) => [l.tripId, l]))

  const {
    history: budgetHistory,
    summaries: budgetSummaries,
    convertedTripCount,
  } = await getProfileBudgetData(startedTrips, workspace.currency)
  const budgetByTrip = new Map(
    budgetSummaries
      .filter((s) => pastTripIds.has(s.tripId))
      .map((s) => [s.tripId, s]),
  )
  const byTripRows = await Promise.all(
    startedTrips
      .filter(
        (t) =>
          learningByTrip.has(t.id) ||
          budgetByTrip.has(t.id) ||
          journalByTrip.has(t.id),
      )
      .map(async (t) => ({
        trip: t,
        learning: learningByTrip.get(t.id) ?? null,
        budget: budgetByTrip.get(t.id) ?? null,
        journal: journalByTrip.get(t.id) ?? null,
        share: await getTripShareState(t.id),
      })),
  )

  return (
    <ProfileBox title="History">
      {byTripRows.length > 0 ? (
        <BoxCard>
          {byTripRows.map(({ trip, learning, budget, journal, share }, i) => (
            <BoxSection
              key={trip.id}
              defaultOpen={i === 0}
              summary={
                <>
                  <h3 className="font-serif text-lg tracking-tight">{trip.name}</h3>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                    {formatDateRange(trip.startDate, trip.endDate)}
                  </p>
                </>
              }
            >
              <div className="px-[18px] py-4">
                <div className="flex justify-end">
                  <ShareTripDialog
                    tripId={trip.id}
                    tripSlug={trip.slug}
                    initialPublic={share.isPublic}
                    initialToken={share.shareToken}
                  />
                </div>
                {learning ? (
                  <TripLearning
                    key={learning.stored?.summaryMd ?? ""}
                    tripId={trip.id}
                    facts={learning.facts}
                    summaryMd={learning.stored?.summaryMd ?? ""}
                    written={learning.stored !== null}
                  />
                ) : null}
                {journal && !(pastTripIds.has(trip.id) && learning?.stored?.summaryMd) ? (
                  <TripJournal
                    record={journal}
                    memberNames={memberNames}
                    currency={trip.homeCurrency}
                  />
                ) : null}
                {budget ? (
                  <TripBudget summary={budget} currency={trip.homeCurrency} />
                ) : null}
              </div>
            </BoxSection>
          ))}
        </BoxCard>
      ) : (
        <p className="text-sm text-muted-foreground">
          Your trips show up here once they start.
        </p>
      )}

      <BudgetHistory
        categories={budgetHistory}
        currency={workspace.currency}
        convertedTripCount={convertedTripCount}
      />
    </ProfileBox>
  )
}
