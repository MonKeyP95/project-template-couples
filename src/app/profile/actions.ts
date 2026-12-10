"use server"

import { updateProfile } from "@/lib/auth/actions"
import { setWorkspaceHome } from "@/lib/workspace/actions"

/** One save for the Basics box: your display name, then the couple's home. */
export async function saveBasics(formData: FormData): Promise<void> {
  await updateProfile(formData)
  await setWorkspaceHome(formData)
}
