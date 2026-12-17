"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { createPaymentToken, revokePaymentToken } from "@/lib/payments/token-actions"
import { ProfileBox } from "./profile-box"

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" })

/** Your phone's token for sending Google Wallet payments to a trip's review list. */
export function PhoneConnectBox({
  intakeUrl,
  createdAt,
}: {
  intakeUrl: string
  createdAt: string | null
}) {
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function run(action: () => Promise<{ token?: string; error?: string }>) {
    setError(null)
    startTransition(async () => {
      const result = await action()
      if (result.error) setError(result.error)
      setToken(result.token ?? null)
    })
  }

  return (
    <ProfileBox
      title="Connect your phone"
      status={createdAt ? { label: "connected", done: true } : undefined}
    >
      <p className="text-sm text-muted-foreground">
        Google Wallet payments on trip days wait on the trip for you to add.
        Your phone sends them here:
      </p>
      <code className="mt-2 block break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">
        {intakeUrl}
      </code>

      {token ? (
        <div className="mt-4">
          <p className="text-sm">Your token. Copy it now. It won&apos;t be shown again.</p>
          <code className="mt-2 block break-all rounded-md bg-muted px-3 py-2 font-mono text-xs select-all">
            {token}
          </code>
        </div>
      ) : createdAt ? (
        <p className="mt-4 text-sm">Connected since {DATE.format(new Date(createdAt))}</p>
      ) : null}

      <div className="mt-4 flex gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={isPending}
          onClick={() => run(createPaymentToken)}
        >
          {createdAt ? "Replace token" : "Create token"}
        </Button>
        {createdAt ? (
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => run(revokePaymentToken)}
          >
            Disconnect
          </Button>
        ) : null}
      </div>

      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </ProfileBox>
  )
}
