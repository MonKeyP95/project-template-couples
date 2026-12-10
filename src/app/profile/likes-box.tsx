import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { CategorySection } from "@/components/category-section"
import { getDiningPreferences } from "@/lib/preferences/dining-queries"
import { BUDGET_BANDS } from "@/lib/preferences/dining-types"
import { saveFoodPreferences } from "@/lib/preferences/dining-actions"
import type { LearnedCategory } from "@/lib/preferences/couple-summary-types"
import { getLikes } from "@/lib/preferences/likes-queries"
import { LIKE_CATEGORIES } from "@/lib/preferences/likes-types"
import { LikeChips } from "./like-chips"
import { ProfileBox } from "./profile-box"

/** What the couple likes, per category: typed and learned likes as chips. */
export async function LikesBox({ workspaceId }: { workspaceId: string }) {
  const dining = await getDiningPreferences(workspaceId)
  const likes = await getLikes(workspaceId)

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
    return {
      empty: own.length === 0,
      chips: <LikeChips category={category} likes={own} />,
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
        <CategorySection title="Food" hint={hint(food.empty)} defaultOpen>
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
        </CategorySection>

        <CategorySection title="Activities" hint={hint(activity.empty)}>
          {activity.chips}
        </CategorySection>

        <CategorySection title="Accommodation" hint={hint(stay.empty)}>
          {stay.chips}
          {stay.empty ? (
            <EmptyLearned>
              Nothing learned yet — this grows from what you book to stay in
              on your trips.
            </EmptyLearned>
          ) : null}
        </CategorySection>

        <CategorySection title="Transport" hint={hint(transport.empty)}>
          {transport.chips}
          {transport.empty ? (
            <EmptyLearned>
              Nothing learned yet — this grows from how you get around on your
              trips.
            </EmptyLearned>
          ) : null}
        </CategorySection>
      </div>
    </ProfileBox>
  )
}

function hint(empty: boolean): string | undefined {
  return empty ? "empty" : undefined
}

function EmptyLearned({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm text-muted-foreground">{children}</p>
}
