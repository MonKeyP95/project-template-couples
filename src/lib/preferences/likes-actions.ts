"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import { getCurrentWorkspace } from "@/lib/workspace/queries"
import { isLikeCategory, likePattern } from "./likes-types"

const UNIQUE_VIOLATION = "23505"

function readLike(formData: FormData) {
  const category = String(formData.get("category") ?? "")
  const name = String(formData.get("name") ?? "").trim().slice(0, 40)
  return name && isLikeCategory(category) ? { category, name } : null
}

/** Adds a typed like. One the couple already has (any case) is left alone. */
export async function addLike(formData: FormData): Promise<void> {
  const like = readLike(formData)
  const workspace = await getCurrentWorkspace()
  if (!like || !workspace) return

  const supabase = await createClient()
  const { error } = await supabase
    .from("likes")
    .insert({ workspace_id: workspace.id, ...like })
  if (error && error.code !== UNIQUE_VIOLATION) throw new Error(error.message)
  revalidatePath("/profile")
}

/** Deletes a like: every row with its category and name, typed and learned. */
export async function deleteLike(formData: FormData): Promise<void> {
  const like = readLike(formData)
  const workspace = await getCurrentWorkspace()
  if (!like || !workspace) return

  const supabase = await createClient()
  const { error } = await supabase
    .from("likes")
    .delete()
    .eq("workspace_id", workspace.id)
    .eq("category", like.category)
    .ilike("name", likePattern(like.name))
  if (error) throw new Error(error.message)
  revalidatePath("/profile")
}
