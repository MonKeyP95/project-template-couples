"use client"

import * as React from "react"

import { logExpense } from "@/lib/trips/actions"
import { attachReceipt } from "@/lib/trips/receipt-actions"
import { prefillFromReading, type ReceiptReading } from "@/lib/trips/receipt-types"
import { ReceiptCameraButton } from "@/components/receipts/receipt-camera-button"
import { deviceToday } from "@/lib/time/today"
import {
  EXPENSE_CATEGORY_DEFAULT,
  type ExpenseCategoryRow,
} from "@/lib/trips/expense-types"

import { useCurrency } from "@/components/currency-context"
import { useExpenseSaved } from "@/components/close-on-expense-saved"

import { defaultDivideDays, splitCents } from "@/lib/trips/divide-expense"
import type { DayLocation } from "@/lib/trips/location-budget-types"

import { DivideDaysPicker } from "./divide-days-picker"
import { ExpenseFields } from "./expense-fields"
import type { MemberToneEntry } from "./packing-tab"
import type { ItineraryLocation } from "@/lib/trips/location-types"
import { parseAmount } from "@/lib/money"

export interface LogExpenseRowProps {
  tripId: string
  tripSlug: string
  currentPersonId: string
  members: Record<string, MemberToneEntry>
  locations: ItineraryLocation[]
  /** The trip's dated days; empty (a dream) hides Divide. */
  itineraryDays: DayLocation[]
  categories: ExpenseCategoryRow[]
  /** Cancel and the close button call this; saving keeps the form open for the next one. */
  onClose: () => void
  /** Prefills, used when adding from a budget breakdown row. A category not in
   * `categories` falls back to the default. */
  initialCategory?: string
  initialLocationId?: string | null
  /** Seeds the fields, used when adding a payment from the phone. */
  prefill?: ExpensePrefill
  /** Called with the new expense's id after a successful save. */
  onLogged?: (expenseId: string) => void
  className?: string
}

export interface ExpensePrefill {
  title: string
  amount: string
  currency: string | null
  paidBy: string
  dayDate: string
}

export function LogExpenseRow({
  tripId,
  tripSlug,
  currentPersonId,
  members,
  locations,
  itineraryDays,
  categories,
  onClose,
  initialCategory,
  initialLocationId = null,
  prefill,
  onLogged,
  className = "bg-card px-5 py-4",
}: LogExpenseRowProps) {
  const { entryCurrency: tripCurrency } = useCurrency()
  const initialDay = React.useMemo(() => deviceToday(), [])
  const defaultCategory =
    categories.find((c) => c.name === initialCategory)?.name ??
    categories.find((c) => c.name === EXPENSE_CATEGORY_DEFAULT)?.name ??
    categories[0]?.name ??
    ""

  const [title, setTitle] = React.useState(prefill?.title ?? "")
  const [amount, setAmount] = React.useState(prefill?.amount ?? "")
  const [category, setCategory] = React.useState<string>(defaultCategory)
  const [paidBy, setPaidBy] = React.useState<string>(prefill?.paidBy ?? currentPersonId)
  const [dayDate, setDayDate] = React.useState<string | null>(prefill?.dayDate ?? initialDay)
  const [locationId, setLocationId] = React.useState<string | null>(
    initialLocationId,
  )
  const [expenseCurrency, setExpenseCurrency] = React.useState(
    prefill?.currency ??
      locations.find((l) => l.id === initialLocationId)?.currency ??
      tripCurrency,
  )

  /** Picking a location re-prefills the currency from it -- that is the whole
   * point of the location carrying one. Handled here rather than in an effect
   * so an explicit chip choice made afterwards is not clobbered. */
  function chooseLocation(value: string | null) {
    setLocationId(value)
    setExpenseCurrency(
      locations.find((l) => l.id === value)?.currency ?? tripCurrency,
    )
    if (divideDays !== null) {
      setDivideDays(defaultDivideDays(itineraryDays, value, category))
    }
  }

  /** Days the expense is divided over; null = a single expense on `dayDate`. */
  const [divideDays, setDivideDays] = React.useState<string[] | null>(null)
  const tripDates = itineraryDays.map((d) => d.dayDate).sort()

  function toggleDivide() {
    setDivideDays(
      divideDays === null
        ? defaultDivideDays(itineraryDays, locationId, category)
        : null,
    )
  }
  const [error, setError] = React.useState<string | null>(null)
  const [isPending, startTransition] = React.useTransition()
  const onSaved = useExpenseSaved()
  const [receiptId, setReceiptId] = React.useState<string | null>(null)
  const [readingReceipt, setReadingReceipt] = React.useState(false)
  const titleRef = React.useRef<HTMLInputElement>(null)

  function fillFromReceipt(reading: ReceiptReading) {
    const next = prefillFromReading(
      { title, amount, currency: expenseCurrency, dayDate },
      reading,
    )
    setTitle(next.title)
    setAmount(next.amount)
    setExpenseCurrency(next.currency)
    setDayDate(next.dayDate)
  }

  React.useEffect(() => {
    titleRef.current?.focus()
  }, [])

  // Closing unmounts the form, which is what resets every field.
  const collapse = onClose

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (isPending || readingReceipt) return
    const trimmedTitle = title.trim()
    const amountNum = parseAmount(amount)
    if (!trimmedTitle) return
    if (!Number.isFinite(amountNum) || amountNum <= 0) return

    const shares =
      divideDays === null
        ? [{ day: dayDate, amount }]
        : splitCents(Math.round(amountNum * 100), divideDays.length).map(
            (cents, i) => ({ day: divideDays[i], amount: (cents / 100).toFixed(2) }),
          )

    startTransition(async () => {
      let firstExpenseId: string | undefined
      for (const share of shares) {
        const result = await logExpense({
          tripId,
          tripSlug,
          title: trimmedTitle,
          amount: share.amount,
          currency: expenseCurrency,
          category,
          paidBy,
          dayDate: share.day,
          locationId,
        })
        if (result.error) {
          setError(result.error)
          return
        }
        firstExpenseId ??= result.expenseId
      }
      setTitle("")
      setAmount("")
      setDivideDays(null)
      setError(null)
      if (receiptId) {
        const attach = await attachReceipt(receiptId, firstExpenseId!, tripSlug)
        setReceiptId(null)
        if (attach.error) setError("Expense saved; receipt left in the pile to match.")
      }
      titleRef.current?.focus()
      onSaved?.()
      onLogged?.(firstExpenseId!)
    })
  }

  const canSubmit =
    title.trim().length > 0 &&
    Number.isFinite(parseAmount(amount)) &&
    parseAmount(amount) > 0 &&
    divideDays?.length !== 0

  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape") collapse()
      }}
      className={className}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          add expense
        </span>
        <button
          type="button"
          onClick={collapse}
          disabled={isPending}
          aria-label="Cancel"
          className="border-0 bg-transparent px-1 font-mono text-[12px] text-muted-foreground hover:text-foreground"
        >
          ×
        </button>
      </div>

      <ExpenseFields
        title={title}
        onTitleChange={setTitle}
        titleRef={titleRef}
        amount={amount}
        onAmountChange={setAmount}
        expenseCurrency={expenseCurrency}
        onExpenseCurrencyChange={setExpenseCurrency}
        dayDate={dayDate}
        onDayDateChange={setDayDate}
        categories={categories}
        category={category}
        onCategoryChange={setCategory}
        tripId={tripId}
        tripSlug={tripSlug}
        paidBy={paidBy}
        onPaidByChange={setPaidBy}
        members={members}
        locations={locations}
        locationId={locationId}
        onLocationChange={chooseLocation}
        disabled={isPending}
        titleAction={
          <>
          {tripDates.length > 0 ? (
            <button
              type="button"
              onClick={toggleDivide}
              disabled={isPending}
              aria-pressed={divideDays !== null}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors ${
                divideDays !== null
                  ? "border-sea bg-sea text-background"
                  : "border-border text-sea hover:text-foreground"
              }`}
            >
              ÷ divide
            </button>
          ) : null}
          <ReceiptCameraButton
            tripId={tripId}
            tripSlug={tripSlug}
            receiptId={receiptId}
            onReceiptIdChange={setReceiptId}
            onReading={fillFromReceipt}
            onBusyChange={setReadingReceipt}
            onError={setError}
            disabled={isPending}
          />
          </>
        }
      />

      {divideDays !== null ? (
        <DivideDaysPicker
          dates={tripDates}
          selected={divideDays}
          onChange={setDivideDays}
          disabled={isPending}
        />
      ) : null}

      {error ? (
        <div className="mt-3 font-mono text-[10px] text-clay">{error}</div>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={collapse}
          disabled={isPending}
          className="border-0 bg-transparent px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground"
        >
          cancel
        </button>
        <button
          type="submit"
          disabled={isPending || readingReceipt || !canSubmit}
          className="rounded-full border-0 bg-sea px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-background disabled:opacity-40"
        >
          {isPending
            ? "…"
            : readingReceipt
              ? "reading receipt…"
              : divideDays && divideDays.length > 1
                ? "divide"
                : "add expense"}
        </button>
      </div>
    </form>
  )
}
