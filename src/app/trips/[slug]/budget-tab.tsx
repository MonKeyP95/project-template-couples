"use client"

import * as React from "react"

import { Avatar, Label, TopoBg } from "@/components/together"
import { AddReceiptsButton } from "@/components/receipts/add-receipts-button"
import { ReceiptPile } from "@/components/receipts/receipt-pile"
import type { Receipt } from "@/lib/trips/receipt-types"
import {
  homeCents,
  isForeign,
  type BudgetSummary,
  type Expense,
  type ExpenseCategoryRow,
} from "@/lib/trips/expense-types"
import { type SavingsContribution } from "@/lib/trips/savings-types"
import { budgetPace } from "@/lib/trips/budget-pace"
import {
  type BudgetMove,
  type DayLocation,
} from "@/lib/trips/location-budget-types"
import { type ItineraryLocation } from "@/lib/trips/location-types"
import { useMoney } from "@/components/money-context"
import { useCurrency } from "@/components/currency-context"
import { LocalEquivalent } from "@/components/local-equivalent"


import { BudgetBreakdown } from "./budget-breakdown"
import { BudgetDrafter } from "./budget-drafter"
import { BudgetToolbar, type BudgetPanel } from "./budget-toolbar"
import { PlanningPlaceDoor } from "./find-a-place-planning"
import { isBufferSubject, type BudgetItem } from "@/lib/trips/budget-item-types"
import { tripDayProgress } from "@/lib/trips/trip-days"
import { PlannedRoom, SavedFigure, SpentFigure } from "./budget-figures"
import { Ledger } from "./budget-ledger"
import { LogExpenseRow } from "./log-expense-row"
import type { MemberToneEntry } from "./packing-tab"
import { PaymentInbox } from "./payment-inbox"
import { SettleUpButtons } from "./settle-up-card"
import type { PaymentItem } from "@/lib/payments/inbox-types"

export interface BudgetTabProps {
  tripId: string
  tripSlug: string
  destination: string
  tripName: string
  tripDays: number
  startDate: string | null
  endDate: string | null
  today: string
  expenses: Expense[]
  expenseCategories: ExpenseCategoryRow[]
  summary: BudgetSummary
  members: Record<string, MemberToneEntry>
  plannedBudgetCents: number
  savedCents: number
  savingsContributions: SavingsContribution[]
  savedPerUser: Record<string, number>
  locations: ItineraryLocation[]
  itineraryDays: DayLocation[]
  moves: BudgetMove[]
  budgetItems: BudgetItem[]
  itinerarySeeds: Record<string, string[]>
  bufferRec: { pct: number; reason: string }
  currentPersonId: string
  receipts: Receipt[]
  /** Server render time, for the receipt pile. */
  nowMs: number
  payments: PaymentItem[]
}

export function BudgetTab({
  tripId,
  tripSlug,
  destination,
  tripName,
  tripDays,
  startDate,
  endDate,
  today,
  expenses,
  expenseCategories,
  summary,
  members,
  plannedBudgetCents,
  savedCents,
  savingsContributions,
  savedPerUser,
  locations,
  itineraryDays,
  moves,
  budgetItems,
  itinerarySeeds,
  bufferRec,
  currentPersonId,
  receipts,
  nowMs,
  payments,
}: BudgetTabProps) {
  const { currency } = useCurrency()
  const totalCents = summary.expenseTotalCents
  // Any foreign row still on a mid-market rate makes the headline approximate.
  const hasUnconfirmed = expenses.some(
    (e) =>
      !e.isSettlement && isForeign(e, currency) && !e.homeAmountConfirmed,
  )

  const locationDays: Record<string, string[]> = {}
  for (const day of itineraryDays) {
    if (day.locationId) (locationDays[day.locationId] ??= []).push(day.dayDate)
  }
  // itemSpan takes the first date of a span for a `once` cost, so order matters.
  for (const dates of Object.values(locationDays)) dates.sort()

  const pace = budgetPace({
    startDate,
    endDate,
    today,
    plannedBudgetCents,
    budgetItems,
    expenses: expenses.map((e) => ({
      category: e.category,
      dayDate: e.dayDate,
      isSettlement: e.isSettlement,
      amountCents: homeCents(e),
    })),
    locationDays,
  })

  const settle = (
    <CompactSettle
      summary={summary}
      currentPersonId={currentPersonId}
      tripId={tripId}
      tripSlug={tripSlug}
    >
      <SplitBreakdown
        members={members}
        paidByUser={summary.expensePaidByUser}
        settlementsByUser={summary.settlementsByUser}
      />
      <SettlementHistory expenses={expenses} members={members} />
    </CompactSettle>
  )

  const saved = (
    <SavedFigure
      tripId={tripId}
      tripSlug={tripSlug}
      plannedBudgetCents={plannedBudgetCents}
      savedCents={savedCents}
      contributions={savingsContributions}
      perUser={savedPerUser}
      members={members}
      currentPersonId={currentPersonId}
    />
  )

  function renderPanel(panel: BudgetPanel, close: () => void) {
    if (panel === "expense") {
      return (
        <>
          <LogExpenseRow
            tripId={tripId}
            tripSlug={tripSlug}
            currentPersonId={currentPersonId}
            members={members}
            locations={locations}
            itineraryDays={itineraryDays}
            categories={expenseCategories}
            onClose={close}
          />
          <div className="border-t border-border px-5 py-3">
            <AddReceiptsButton tripId={tripId} tripSlug={tripSlug} label="several receipts" />
          </div>
        </>
      )
    }
    if (panel === "saved") return saved
    return settle
  }

  // The buffer is unplanned room by design, so it is not "planned".
  const plannedLinesCents = budgetItems
    .filter((it) => !isBufferSubject(it.subject))
    .reduce((s, it) => s + it.amountCents, 0)

  const drafter = (
    <BudgetDrafter
      tripId={tripId}
      tripSlug={tripSlug}
      tripName={tripName}
      tripDays={tripDays}
      plannedBudgetCents={plannedBudgetCents}
      locations={locations}
      itineraryDays={itineraryDays}
      memberCount={Object.keys(members).length}
      initialItems={budgetItems}
      itinerarySeeds={itinerarySeeds}
      bufferRec={bufferRec}
      expenseCategories={expenseCategories}
      header={
        <PlannedRoom
          plannedCents={plannedLinesCents}
          plannedBudgetCents={plannedBudgetCents}
          className="px-5 pt-3"
        />
      }
    />
  )

  return (
    <section>
      <div className="relative overflow-hidden bg-dusk-tint px-5 pt-6 pb-4 lg:hidden">
        <TopoBg tone="sea" opacity={0.1} />
        <div className="relative">
          <Label>Budget · {tripName}</Label>
        </div>
      </div>

      <BudgetToolbar
        tripSlug={tripSlug}
        title={
          <h2 className="font-serif text-[40px] leading-none text-foreground">
            <em className="text-sea">Budget</em>
          </h2>
        }
        door={
          <PlanningPlaceDoor
            tripId={tripId}
            tripSlug={tripSlug}
            destination={destination}
          />
        }
        drafter={drafter}
        renderPanel={renderPanel}
      />

      <PaymentInbox
        items={payments}
        tripId={tripId}
        tripSlug={tripSlug}
        members={members}
        locations={locations}
        itineraryDays={itineraryDays}
        categories={expenseCategories}
        currentPersonId={currentPersonId}
      />

      {/* Headline: spent against the budget */}
      <div className="mx-5 my-4 overflow-hidden rounded-xl border border-border bg-card">
        <div className="px-5 pt-4 pb-4">
          <SpentFigure
            tripId={tripId}
            tripSlug={tripSlug}
            spentCents={totalCents}
            plannedBudgetCents={plannedBudgetCents}
            hasUnconfirmed={hasUnconfirmed}
            pace={pace}
            dayProgress={tripDayProgress(startDate, endDate, today)}
          />
          <PlannedRoom
            plannedCents={plannedLinesCents}
            plannedBudgetCents={plannedBudgetCents}
            className="mt-1"
          />
        </div>
      </div>

      {/* Spent against plan, by category or place */}
      <BudgetBreakdown
        tripId={tripId}
        tripSlug={tripSlug}
        currentPersonId={currentPersonId}
        expenses={expenses}
        budgetItems={budgetItems}
        categories={expenseCategories}
        locations={locations}
        itineraryDays={itineraryDays}
        members={members}
        tripStarted={startDate !== null && today >= startDate}
      />

      {/* What you spent */}
      <div className="px-5 pt-4">
        <ReceiptPile
          tripSlug={tripSlug}
          receipts={receipts}
          expenses={expenses}
          nowMs={nowMs}
        />
      </div>
      {/* Desktop: ledger and settle-up side by side in boxes. Phone: ledger only. */}
      <div className="lg:mx-5 lg:my-4 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:[&>div:first-child]:border-t-0">
          <Ledger
            expenses={expenses}
            today={today}
            moves={moves}
            members={members}
            tripSlug={tripSlug}
            locations={locations}
            itineraryDays={itineraryDays}
            categories={expenseCategories}
            contributions={savingsContributions}
            receipts={receipts}
          />
        </div>
        <div className="hidden lg:flex lg:flex-col lg:gap-4">
          <SideBox label="Settle up">{settle}</SideBox>
          <SideBox label="Savings">{saved}</SideBox>
        </div>
      </div>
    </section>
  )
}

/** A labelled box in the desktop column beside the ledger. */
function SideBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="px-5 pt-4 pb-1">
        <Label>{label}</Label>
      </div>
      {children}
    </div>
  )
}

function SplitBreakdown({
  members,
  paidByUser,
  settlementsByUser,
}: {
  members: Record<string, MemberToneEntry>
  paidByUser: Record<string, number>
  settlementsByUser: Record<string, number>
}) {
  const { money } = useMoney()
  const { currency } = useCurrency()
  const fmt = (cents: number) => money(cents, currency)
  const entries = Object.entries(members)
  if (entries.length !== 2) return null
  return (
    <div className="px-5 pb-3 pt-3">
      <div className="grid grid-cols-2 gap-2.5">
        {entries.map(([userId, member]) => {
          const otherId = entries.find(([id]) => id !== userId)?.[0] ?? ""
          const sent = settlementsByUser[userId] ?? 0
          const received = settlementsByUser[otherId] ?? 0
          return (
            <div
              key={userId}
              className="rounded-lg border border-border bg-card px-3.5 py-3"
            >
              <div className="flex items-center gap-2">
                <Avatar name={member.initial} size={18} tone={member.tone} />
                <span className="font-serif text-[14px] italic text-foreground">
                  {member.displayName}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                paid
              </div>
              <div className="t-num mt-0.5 text-[22px] text-foreground">
                {fmt(paidByUser[userId] ?? 0)}
              </div>
              {sent > 0 ? (
                <div className="mt-2 flex items-baseline justify-between border-t border-rule pt-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-moss">
                    settled
                  </span>
                  <span className="t-num text-[13px] text-foreground">
                    {fmt(sent)}
                  </span>
                </div>
              ) : null}
              {received > 0 ? (
                <div className="mt-2 flex items-baseline justify-between border-t border-rule pt-2">
                  <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                    received
                  </span>
                  <span className="t-num text-[13px] text-foreground">
                    {fmt(received)}
                  </span>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CompactSettle({
  summary,
  currentPersonId,
  tripId,
  tripSlug,
  children,
}: {
  summary: BudgetSummary
  currentPersonId: string
  tripId: string
  tripSlug: string
  children?: React.ReactNode
}) {
  const { money } = useMoney()
  const { currency } = useCurrency()
  const fmt = (cents: number) => money(cents, currency)
  const owedCents = Math.abs(summary.netBalanceCents)
  const isSquare = owedCents === 0

  const youPay = summary.debtorUserId === currentPersonId
  const youGet = summary.creditorUserId === currentPersonId
  const label = isSquare
    ? "all square"
    : youPay
      ? "you pay"
      : youGet
        ? "you're owed"
        : "owed"

  return (
    <div>
      <div className="border-b border-border px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <SettleUpButtons owedCents={owedCents} tripId={tripId} tripSlug={tripSlug} />
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                {label}
              </div>
              <div className="t-num text-[18px] text-foreground">
                {fmt(owedCents)}
              </div>
              <LocalEquivalent homeCents={owedCents} className="text-[10px]" />
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  )
}

const HISTORY_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
})

function SettlementHistory({
  expenses,
  members,
}: {
  expenses: Expense[]
  members: Record<string, MemberToneEntry>
}) {
  const { money } = useMoney()
  const { currency } = useCurrency()
  const fmt = (cents: number) => money(cents, currency)
  const settlements = expenses
    .filter((e) => e.isSettlement)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <div className="px-5 pb-5 pt-1">
      <Label>Settlement history</Label>
      {settlements.length === 0 ? (
        <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          No settlements yet
        </div>
      ) : (
        <div className="mt-2">
          {settlements.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-3 border-t border-border py-2.5"
            >
              <div className="flex items-center gap-2">
                <Avatar
                  name={members[s.paidBy]?.initial ?? "?"}
                  size={16}
                  tone={members[s.paidBy]?.tone ?? "sea"}
                />
                <span className="text-[13px] text-foreground">
                  {members[s.paidBy]?.displayName ?? "Someone"} paid
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {HISTORY_DATE.format(new Date(s.createdAt))}
                </span>
                <span className="t-num text-[14px] text-foreground">
                  {fmt(s.amountCents)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
