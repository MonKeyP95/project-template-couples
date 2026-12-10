import "server-only"
import type Anthropic from "@anthropic-ai/sdk"
import { runAgent, type AgentDescriptor } from "../runtime"
import type { LearnedCategory, TasteSignal } from "@/lib/preferences/couple-summary-types"
import { cleanLearnedLikes, type LearnedLike } from "@/lib/preferences/likes-types"

/**
 * The per-trip summary AI: one call per finished trip. Reads the trip's
 * counted facts and its signals across food, activities, stays and transport,
 * and returns a few lines on what this trip teaches about the couple plus the
 * likes it shows, through record_trip_learning. The facts themselves are never
 * rewritten here. Edit `tripPrompt` to change it.
 */

export interface SummarizeTripInput {
  tripName: string
  facts: string
  signals: Partial<Record<LearnedCategory, TasteSignal[]>>
  /** The current summary, which may hold the couple's own edits. */
  currentMd: string
  /** Existing like names in the workspace, by category, to reuse. */
  likeNames: Partial<Record<LearnedCategory, string[]>>
}

export interface TripLearning {
  bulletsMd: string
  likes: LearnedLike[]
}

const HEADING: Record<LearnedCategory, string> = {
  food: "Food",
  activity: "Activities",
  accommodation: "Places to stay",
  transport: "Getting around",
}

function signalToLine(s: TasteSignal): string {
  if (s.kind === "rated") {
    const note = s.note ? ` · ${s.note}` : ""
    return `- ${s.text} · rated ${s.rating}/5${note}`
  }
  if (s.kind === "planned") return `- ${s.text} · planned (not rated)`
  if (s.kind === "used") return `- ${s.text} · booked & paid on a trip (real)`
  return `- ${s.text} · wanted`
}

function signalsBlock(signals: SummarizeTripInput["signals"]): string {
  const blocks = (Object.keys(HEADING) as LearnedCategory[])
    .filter((c) => signals[c]?.length)
    .map((c) => `${HEADING[c]}:\n${signals[c]!.map(signalToLine).join("\n")}`)
  return blocks.join("\n\n") || "- nothing logged"
}

function likeNamesBlock(names: SummarizeTripInput["likeNames"]): string {
  const lines = (Object.keys(HEADING) as LearnedCategory[])
    .filter((c) => names[c]?.length)
    .map((c) => `- ${c}: ${names[c]!.join(", ")}`)
  if (!lines.length) return "They have no likes recorded yet."
  return (
    `Their likes so far:\n${lines.join("\n")}\n` +
    `When a like you find means the same as one of these, use that exact name.`
  )
}

function tripPrompt(input: SummarizeTripInput): string {
  const current = input.currentMd.trim()
    ? `Their current summary of this trip (may include their own edits; keep ` +
      `what still holds):\n\n${input.currentMd.trim()}`
    : "There is no summary of this trip yet."
  return (
    `A couple finished a trip: ${input.tripName}.\n` +
    `Counted facts: ${input.facts}\n\n` +
    `What they rated, planned, wanted and paid for:\n\n` +
    `${signalsBlock(input.signals)}\n\n` +
    `${current}\n\n` +
    `${likeNamesBlock(input.likeNames)}\n\n` +
    `Write 2 to 4 short markdown bullets on what this trip teaches about the ` +
    `couple as travellers: their taste, their pace, how they like to stay and ` +
    `get around, and anything worth doing differently. Don't repeat the facts ` +
    `as numbers; interpret them. Weight ratings and real bookings above plans ` +
    `and wishes. Also list every thing they did on this trip as a like: ` +
    `anything planned, booked or rated (the trip is over, so a plan was ` +
    `done). A rating judges the place, not the thing: a low-rated surf spot ` +
    `still means they surf, so name the generic thing. Leave out only what ` +
    `was wanted and never done. Return the record_trip_learning tool.`
  )
}

type Raw = { bullets?: string; likes?: { category?: string; name?: string; place?: string }[] }

// No toolChoice: Haiku 5.5 rejects a forced tool choice (see suggestion.ts);
// the prompt asks for the tool. maxTokens leaves room for thinking.
const summarizeTripAgent: AgentDescriptor<SummarizeTripInput, TripLearning> = {
  name: "summarize-trip",
  model: "claude-haiku-5-5",
  maxTokens: 6000,
  tools: ["record_trip_learning"],
  mcpServers: [],
  buildInput: (input) => tripPrompt(input),
  parseOutput: (message) => {
    const block = message.content.find(
      (b): b is Anthropic.ToolUseBlock =>
        b.type === "tool_use" && b.name === "record_trip_learning",
    )
    if (!block) throw new Error("No trip learning returned")
    const raw = block.input as Raw
    return { bulletsMd: (raw.bullets ?? "").trim(), likes: cleanLearnedLikes(raw.likes ?? []) }
  },
}

export function summarizeTrip(input: SummarizeTripInput): Promise<TripLearning> {
  return runAgent(summarizeTripAgent, input)
}
