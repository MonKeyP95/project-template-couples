"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  discardTripLearning,
  refreshTripLearning,
  saveTripLearning,
} from "@/lib/preferences/trip-summary-actions"

/** One finished trip's summary: the counted facts, then the AI lines, which
 * save on blur. Refresh rewrites them; discard brings the previous text back.
 * The parent keys this on the stored text, so a new version remounts it. */
export function TripLearning({
  tripId,
  facts,
  summaryMd,
  written,
}: {
  tripId: string
  facts: string
  summaryMd: string
  /** False until the summary row exists (it is being written). */
  written: boolean
}) {
  const [text, setText] = React.useState(summaryMd)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function run(action: () => Promise<{ error?: string }>) {
    setBusy(true)
    setError((await action()).error ?? null)
    setBusy(false)
  }

  return (
    <div className="mt-4">
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {"What we've learned"}
      </p>
      <p className="mt-2 text-[12.5px] text-muted-foreground">{facts}</p>
      {written ? (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text !== summaryMd && run(() => saveTripLearning(tripId, text))}
          rows={4}
          placeholder="Nothing logged on this trip to learn from."
          className="mt-2 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
        />
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Writing it...</p>
      )}
      <div className="mt-2 flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => run(() => refreshTripLearning(tripId))}
        >
          {busy ? "Working..." : "Refresh"}
        </Button>
        {written && summaryMd ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => run(() => discardTripLearning(tripId))}
          >
            Discard
          </Button>
        ) : null}
        {error ? <span className="text-xs text-clay">{error}</span> : null}
      </div>
    </div>
  )
}
