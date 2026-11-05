"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { useHydrated } from "@/lib/use-hydrated";

export function GoogleButton({ next }: { next: string }) {
  const isHydrated = useHydrated();
  const [pending, setPending] = useState(false);

  async function start() {
    setPending(true);
    // Errors come back to /logowanie?error=..., which the page turns into a message.
    await authClient.signIn.social({
      provider: "google",
      callbackURL: next,
      errorCallbackURL: "/logowanie",
    });
  }

  return (
    <Button
      variant="secondary"
      className="w-full"
      disabled={!isHydrated || pending}
      onClick={start}
    >
      {authContent.signIn.google}
    </Button>
  );
}

export function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-sm text-muted">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {authContent.signIn.or}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  );
}
