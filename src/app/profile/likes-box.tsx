import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CategorySection } from "@/components/category-section"
import { getDiningPreferences } from "@/lib/preferences/dining-queries"
import { BUDGET_BANDS } from "@/lib/preferences/dining-types"
import { saveFoodPreferences } from "@/lib/preferences/dining-actions"
import {
  getCoupleSummary,
  countSignals,
} from "@/lib/preferences/couple-summary-queries"
import {
  signalFloor,
  type LearnedCategory,
} from "@/lib/preferences/couple-summary-types"
import { getLikes } from "@/lib/preferences/likes-queries"
import { LIKE_CATEGORIES } from "@/lib/preferences/likes-types"
import { isAiEnabled } from "@/lib/ai/ai-mode"
import { LearnedSummary } from "./learned-summary"
import { LikeChips } from "./like-chips"
import { ProfileBox } from "./profile-box"

/** What the couple likes, per category: their likes plus what was learned. */
export async function LikesBox({ workspaceId }: { workspaceId: string }) {
  const dining = await getDiningPreferences(workspaceId)
  const likes = await getLikes(workspaceId)
  const learned = await Promise.all(
    LIKE_CATEGORIES.map((c) => loadLearned(workspaceId, c)),
  )
  const aiOn = await isAiEnabled()

  const foodKey = [
    dining.budgetBand,
    dining.vibeTags.join(","),
    dining.dietary.join(","),
  ].join("|")

  const filled = LIKE_CATEGORIES.filter((c) =>
    likes.some((l) => l.category === c),
  ).length

  const section = (category: LearnedCategory) => {
    const own = likes.filter((l) => l.category === category)
    const learnedOne = learned[LIKE_CATEGORIES.indexOf(category)]
    return {
      hint: own.length || learnedOne.shown ? undefined : "empty",
      chips: <LikeChips category={category} likes={own} />,
      summary: learnedOne.shown ? (
        <LearnedSummary
          category={category}
          summaryMd={learnedOne.summaryMd}
          ratingCount={learnedOne.signals}
          countAtGeneration={learnedOne.countAtGeneration}
          aiOn={aiOn}
        />
      ) : null,
    }
  }
  const food = section("food")
  const activity = section("activity")
  const stay = section("accommodation")
  const transport = section("transport")

  return (
    <ProfileBox
      title="What we like"
      status={{ label: `${filled} of 4`, done: filled === 4 }}
    >
      <p className="text-xs text-muted-foreground">
        The AI uses this to suggest places.
      </p>
      <div className="mt-4 flex flex-col gap-5">
        <CategorySection title="Food" hint={food.hint} defaultOpen>
          {food.chips}
          <form key={foodKey} action={saveFoodPreferences} className="mt-4">
            <label className="block text-xs text-muted-foreground">
              Budget
              <select
                name="budget_band"
                defaultValue={dining.budgetBand}
                className="mt-1 block w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm"
              >
                {BUDGET_BANDS.map((band) => (
                  <option key={band} value={band}>
                    {band}
                  </option>
                ))}
              </select>
            </label>
            <Input
              name="vibe_tags"
              placeholder="Vibe (e.g. quiet, walkable, lively)"
              defaultValue={dining.vibeTags.join(", ")}
              className="mt-3"
            />
            <Input
              name="dietary"
              placeholder="Dietary (e.g. vegetarian, gluten-free)"
              defaultValue={dining.dietary.join(", ")}
              className="mt-3"
            />
            <Button type="submit" variant="outline" size="sm" className="mt-4">
              Save food
            </Button>
          </form>
          {food.summary}
        </CategorySection>

        <CategorySection title="Activities" hint={activity.hint}>
          {activity.chips}
          {activity.summary}
        </CategorySection>

        <CategorySection title="Accommodation" hint={stay.hint}>
          {stay.chips}
          {stay.summary ?? (
            <EmptyLearned>
              Nothing learned yet — this grows from what you book to stay in
              on your trips.
            </EmptyLearned>
          )}
        </CategorySection>

        <CategorySection title="Transport" hint={transport.hint}>
          {transport.chips}
          {transport.summary ?? (
            <EmptyLearned>
              Nothing learned yet — this grows from how you get around on your
              trips.
            </EmptyLearned>
          )}
        </CategorySection>
      </div>
    </ProfileBox>
  )
}

function EmptyLearned({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm text-muted-foreground">{children}</p>
}

/** A category's learned summary and whether it has enough signals to show. */
async function loadLearned(workspaceId: string, category: LearnedCategory) {
  const summary = await getCoupleSummary(workspaceId, category)
  const signals = await countSignals(workspaceId, category)
  return {
    shown: signals >= signalFloor(category),
    summaryMd: summary.summaryMd,
    signals,
    countAtGeneration: summary.ratingCountAtGeneration,
  }
}
