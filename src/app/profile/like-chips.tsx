import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { LearnedCategory } from "@/lib/preferences/couple-summary-types"
import { addLike, deleteLike } from "@/lib/preferences/likes-actions"
import type { Like } from "@/lib/preferences/likes-types"

const PLACEHOLDER: Record<LearnedCategory, string> = {
  food: "Add a food (e.g. seafood)",
  activity: "Add an activity (e.g. surf)",
  accommodation: "Add a kind of stay (e.g. small guesthouse)",
  transport: "Add a way to get around (e.g. scooter)",
}

/** One category's likes as a removable bulleted list, plus an add field. */
export function LikeChips({
  category,
  likes,
}: {
  category: LearnedCategory
  likes: Like[]
}) {
  return (
    <div className="flex flex-col gap-3">
      {likes.length ? (
        <ul className="list-disc pl-5 text-sm marker:text-muted-foreground">
          {likes.map((like) => (
            <li key={like.name}>
              <LikeRow category={category} like={like} />
            </li>
          ))}
        </ul>
      ) : null}
      <form action={addLike} className="flex gap-2">
        <input type="hidden" name="category" value={category} />
        <Input name="name" placeholder={PLACEHOLDER[category]} maxLength={40} />
        <Button type="submit" variant="outline" size="sm">
          Add
        </Button>
      </form>
    </div>
  )
}

function LikeRow({ category, like }: { category: LearnedCategory; like: Like }) {
  return (
    <form action={deleteLike} className="flex items-center gap-1">
      <input type="hidden" name="category" value={category} />
      <input type="hidden" name="name" value={like.name} />
      <span>{like.name}</span>
      {like.trips ? (
        <span className="text-muted-foreground">
          · {like.trips} {like.trips === 1 ? "trip" : "trips"}
        </span>
      ) : null}
      <button
        type="submit"
        aria-label={`Remove ${like.name}`}
        className="rounded-full px-1.5 text-muted-foreground hover:text-foreground"
      >
        ×
      </button>
    </form>
  )
}
