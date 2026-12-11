// Pure types + helpers for taste categories and the signals a trip leaves. No
// server-only import, so client components can share them (the *-types.ts
// split rule).

export type LearnedCategory = "food" | "activity" | "accommodation" | "transport"

/** Meal words -> food; everything else -> activity. Best-effort; the summariser
 * still reads the text, so a mis-tag is low stakes. */
const MEAL_WORDS = [
  "breakfast",
  "brunch",
  "lunch",
  "dinner",
  "cafe",
  "café",
  "coffee",
  "restaurant",
  "eat",
  "food",
  "dining",
  "bar",
  "drinks",
  "snack",
]

export function inferRatingCategory(text: string): LearnedCategory {
  const t = text.toLowerCase()
  return MEAL_WORDS.some((w) => t.includes(w)) ? "food" : "activity"
}

/** One piece of evidence about the couple's taste in a category: "used" (a real
 * expense) is the strong kind; "planned" (on the itinerary) and "wanted" (a
 * category detail tag) are lighter hints. The per-trip call weights them accordingly. */
export interface TasteSignal {
  text: string
  kind: "planned" | "wanted" | "used"
}

/** The budget expense-category name whose real expenses feed a learned category,
 * for the two categories that learn from actual spending. Food/Activity return
 * null — they learn from plans and detail tags, not expenses. */
export function learnedCategoryToExpenseName(
  category: LearnedCategory,
): string | null {
  if (category === "accommodation") return "Accommodation"
  if (category === "transport") return "Transportation"
  return null
}
