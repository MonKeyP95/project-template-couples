import "server-only"
import { runAgent, joinText, type AgentDescriptor } from "../runtime"

/**
 * The couple-profile AI: a summary of the per-trip summaries. Reads the facts
 * counted across all trips and each trip's AI lines, and writes a few lines on
 * who the couple are as travellers. Places they've been are context, never a
 * preference to repeat. Edit `buildInput` to change it.
 */

export interface SummarizeProfileInput {
  /** Counted facts across trips, as markdown bullets. */
  facts: string
  trips: { tripName: string; summaryMd: string }[]
  /** The current taste lines, which may hold the couple's own edits. */
  currentMd: string
}

function profilePrompt(input: SummarizeProfileInput): string {
  const current = input.currentMd.trim()
    ? `Their current profile (may include their own edits; keep what still ` +
      `holds):\n\n${input.currentMd.trim()}`
    : "There is no profile yet."
  const trips = input.trips.map((t) => `### ${t.tripName}\n${t.summaryMd}`).join("\n\n")
  return (
    `A couple's travel history.\n\nCounted facts across their trips:\n${input.facts}\n\n` +
    `What each trip taught, newest first:\n\n${trips}\n\n${current}\n\n` +
    `Write 3 to 6 short markdown bullets on who they are as travellers across ` +
    `trips: taste, pace, how they like to stay and get around, and lessons ` +
    `worth keeping. Interpret; don't restate the numbers. The places they've ` +
    `been are places they already know, not a preference to go back; never ` +
    `suggest destinations. Return only the bullets.`
  )
}

const summarizeProfileAgent: AgentDescriptor<SummarizeProfileInput, string> = {
  name: "summarize-profile",
  model: "claude-haiku-5-5",
  maxTokens: 1024,
  mcpServers: [],
  buildInput: (input) => profilePrompt(input),
  parseOutput: (message) => joinText(message),
}

export function summarizeProfile(input: SummarizeProfileInput): Promise<string> {
  return runAgent(summarizeProfileAgent, input)
}
