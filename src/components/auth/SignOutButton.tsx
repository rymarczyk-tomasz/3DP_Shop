"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { authContent } from "@/content/pl/auth";
import { useSignOut } from "@/lib/auth/use-session-state";

type SignOutButtonProps = Pick<ComponentProps<typeof Button>, "variant" | "className">;

export function SignOutButton({ variant = "secondary", className }: SignOutButtonProps) {
  const { pending, signOut } = useSignOut();
  return (
    <Button variant={variant} className={className} disabled={pending} onClick={signOut}>
      {authContent.account.signOut}
    </Button>
  );
}
