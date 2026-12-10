"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { ensureTripSummaries } from "@/lib/preferences/trip-summary-actions"

/** Writes the summary of every finished trip that has none, once per page
 * load, and refreshes the page when it wrote any. Renders nothing. */
export function EnsureTripSummaries() {
  const router = useRouter()
  const started = React.useRef(false)
  React.useEffect(() => {
    if (started.current) return
    started.current = true
    ensureTripSummaries().then(({ written }) => {
      if (written > 0) router.refresh()
    })
  }, [router])
  return null
}
