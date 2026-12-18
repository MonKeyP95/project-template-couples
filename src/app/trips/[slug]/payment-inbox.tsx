"use client"

import * as React from "react"

import { useMoney } from "@/components/money-context"
import { dismissPayment } from "@/lib/payments/inbox-actions"
import type { PaymentItem } from "@/lib/payments/inbox-types"
import type { ExpenseCategoryRow } from "@/lib/trips/expense-types"
import type { DayLocation } from "@/lib/trips/location-budget-types"
import type { ItineraryLocation } from "@/lib/trips/location-types"

import { LogExpenseRow } from "./log-expense-row"
import type { MemberToneEntry } from "./packing-tab"

interface PaymentInboxProps {
  items: PaymentItem[]
  tripId: string
  tripSlug: string
  members: Record<string, MemberToneEntry>
  locations: ItineraryLocation[]
  itineraryDays: DayLocation[]
  categories: ExpenseCategoryRow[]
  currentPersonId: string
}

const DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})

/** Payments sent from the phone, each waiting for Add (becomes an expense) or x. */
export function PaymentInbox(props: PaymentInboxProps) {
  const [openId, setOpenId] = React.useState<string | null>(null)
  if (props.items.length === 0) return null

  return (
    <div id="payments" className="mx-5 my-4 overflow-hidden rounded-xl border border-border bg-card">
      <div className="px-5 pt-4 pb-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        To review · {props.items.length}
      </div>
      {props.items.map((item) => (
        <PaymentRow
          key={item.id}
          item={item}
          open={openId === item.id}
          onOpen={() => setOpenId(item.id)}
          onClose={() => setOpenId(null)}
          {...props}
        />
      ))}
    </div>
  )
}

interface PaymentRowProps extends PaymentInboxProps {
  item: PaymentItem
  open: boolean
  onOpen: () => void
  onClose: () => void
}

function PaymentRow({ item, open, onOpen, onClose, ...props }: PaymentRowProps) {
  const { money, moneyInput } = useMoney()
  const [isPending, startTransition] = React.useTransition()
  const payer = props.members[item.paidBy]
  const name = item.merchant || item.rawTitle || item.rawText.split("\n")[0]
  const when = `${DAY.format(new Date(`${item.localDate}T00:00:00Z`))}${
    item.localTime ? ` ${item.localTime.slice(0, 5)}` : ""
  }`

  function dismiss() {
    startTransition(async () => {
      await dismissPayment(item.id, props.tripSlug)
    })
  }

  return (
    <div className="border-t border-border">
      <div className="flex items-center gap-3 px-5 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] text-foreground">
            {name}
            {item.isRepeat ? (
              <span className="ml-2 rounded-full border border-clay px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-clay">
                duplicate
              </span>
            ) : null}
          </div>
          <div className="font-mono text-[10px] text-muted-foreground">
            {when}
            {payer ? ` · ${payer.displayName ?? payer.initial}` : ""}
          </div>
        </div>
        {item.amountCents !== null && item.currency ? (
          <div className="shrink-0 font-mono text-[13px] text-foreground">
            {money(item.amountCents, item.currency)}
          </div>
        ) : null}
        <button
          type="button"
          onClick={open ? onClose : onOpen}
          disabled={isPending}
          className="shrink-0 rounded-full border-0 bg-sea px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-background disabled:opacity-40"
        >
          add
        </button>
        <button
          type="button"
          onClick={dismiss}
          disabled={isPending}
          aria-label="Dismiss"
          className="shrink-0 border-0 bg-transparent px-1 font-mono text-[14px] text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          ×
        </button>
      </div>
      {open ? (
        <LogExpenseRow
          tripId={props.tripId}
          tripSlug={props.tripSlug}
          currentPersonId={props.currentPersonId}
          members={props.members}
          locations={props.locations}
          itineraryDays={props.itineraryDays}
          categories={props.categories}
          onClose={onClose}
          prefill={{
            title: name,
            amount: item.amountCents !== null ? moneyInput(item.amountCents) : "",
            currency: item.currency,
            paidBy: payer?.personId ?? props.currentPersonId,
            dayDate: item.localDate,
          }}
          onLogged={() => {
            onClose()
            dismiss()
          }}
          className="border-t border-border bg-background px-5 py-4"
        />
      ) : null}
    </div>
  )
}
