"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  discardCoupleProfile,
  refreshCoupleProfile,
  saveCoupleProfile,
} from "@/lib/preferences/couple-profile-actions"

/** The couple profile's AI taste lines, saved on blur. Refresh rewrites them
 * from every trip's summary; discard brings the previous text back. The parent
 * keys this on the stored text, so a new version remounts it. */
export function CoupleProfileTaste({
  summaryMd,
  written,
}: {
  summaryMd: string
  /** False until the profile row exists. */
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
        Taste
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== summaryMd && run(() => saveCoupleProfile(text))}
        rows={6}
        placeholder={written ? "" : "Written once your trips have summaries."}
        className="mt-2 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
      />
      <div className="mt-2 flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => run(refreshCoupleProfile)}
        >
          {busy ? "Working..." : "Refresh"}
        </Button>
        {written && summaryMd ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => run(discardCoupleProfile)}
          >
            Discard
          </Button>
        ) : null}
        {error ? <span className="text-xs text-clay">{error}</span> : null}
      </div>
    </div>
  )
}
