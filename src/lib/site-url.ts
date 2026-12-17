/** Links that leave this machine (invites, the phone's payment address) always
 * point at the deployed app, never at whatever origin generated them. Local dev
 * and prod share one Supabase project, so a token minted locally is valid there. */
export const PUBLIC_SITE_URL = "https://project-template-couples.vercel.app"
