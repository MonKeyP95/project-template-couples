import "server-only"
import { runAgent, joinText, type AgentDescriptor } from "../runtime"
import type { TasteSignal } from "@/lib/preferences/couple-summary-types"
import { signalToLine } from "./summarize-taste"

/**
 * The per-trip summary AI: one call per finished trip. Reads the trip's
 * counted facts and its signals across food, activities, stays and transport,
 * and writes a few lines on what this trip teaches about the couple. The facts
 * themselves are never rewritten here. Edit `buildInput` to change it.
 */

export interface SummarizeTripInput {
  tripName: string
  facts: string
  signals: TasteSignal[]
  /** The current summary, which may hold the couple's own edits. */
  currentMd: string
}

function tripPrompt(input: SummarizeTripInput): string {
  const current = input.currentMd.trim()
    ? `Their current summary of this trip (may include their own edits; keep ` +
      `what still holds):\n\n${input.currentMd.trim()}`
    : "There is no summary of this trip yet."
  return (
    `A couple finished a trip: ${input.tripName}.\n` +
    `Counted facts: ${input.facts}\n\n` +
    `What they rated, planned, wanted and paid for:\n` +
    `${input.signals.map(signalToLine).join("\n") || "- nothing logged"}\n\n` +
    `${current}\n\n` +
    `Write 2 to 4 short markdown bullets on what this trip teaches about the ` +
    `couple as travellers: their taste, their pace, how they like to stay and ` +
    `get around, and anything worth doing differently. Don't repeat the facts ` +
    `as numbers; interpret them. Weight ratings and real bookings above plans ` +
    `and wishes. Return only the bullets.`
  )
}

const summarizeTripAgent: AgentDescriptor<SummarizeTripInput, string> = {
  name: "summarize-trip",
  model: "claude-haiku-5-5",
  maxTokens: 1024,
  mcpServers: [],
  buildInput: (input) => tripPrompt(input),
  parseOutput: (message) => joinText(message),
}

export function summarizeTrip(input: SummarizeTripInput): Promise<string> {
  return runAgent(summarizeTripAgent, input)
}
