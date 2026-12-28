"use client";

import { Button } from "@/components/ui/Button";
import { useHydrated } from "@/lib/use-hydrated";

type AuthSubmitButtonProps = { pending: boolean; label: string; pendingLabel: string };

// The button stays off until hydration, so the browser never submits a password natively.
export function AuthSubmitButton({ pending, label, pendingLabel }: AuthSubmitButtonProps) {
  const isHydrated = useHydrated();
  return (
    <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
      {pending ? pendingLabel : label}
    </Button>
  );
}
