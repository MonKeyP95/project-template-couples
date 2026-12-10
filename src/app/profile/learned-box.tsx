import { coupleFactsMd } from "@/lib/preferences/couple-facts"
import { getCoupleProfile, loadCoupleFacts } from "@/lib/preferences/couple-profile-queries"
import type { CurrentWorkspace } from "@/lib/workspace/queries"
import { CoupleProfileTaste } from "./couple-profile-taste"
import { ProfileBox } from "./profile-box"

/** The couple profile file: facts counted across every finished trip, then the
 * AI taste lines, which the couple can edit. Hidden until a trip has ended. */
export async function LearnedBox({ workspace }: { workspace: CurrentWorkspace }) {
  const facts = await loadCoupleFacts(workspace)
  if (facts.tripCount === 0) return null
  const stored = await getCoupleProfile(workspace.id)
  const rows = coupleFactsMd(facts)
    .split("\n")
    .map((line) => line.replace(/^- /, ""))

  return (
    <ProfileBox title="What we've learned">
      <p className="text-xs text-muted-foreground">
        Counted from every finished trip, plus a few lines the AI writes from them.
      </p>
      <ul className="mt-4 flex flex-col gap-1 text-[12.5px] text-muted-foreground">
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
      <CoupleProfileTaste
        key={stored?.summaryMd ?? ""}
        summaryMd={stored?.summaryMd ?? ""}
        written={stored !== null}
      />
    </ProfileBox>
  )
}
