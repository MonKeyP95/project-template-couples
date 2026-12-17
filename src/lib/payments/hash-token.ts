import { createHash } from "node:crypto"

/** sha256 hex of a phone token: what payment_tokens stores and capture_payment looks up. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}
