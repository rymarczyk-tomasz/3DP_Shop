"use client";

import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/Button";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";

type SignOutButtonProps = Pick<ComponentProps<typeof Button>, "variant" | "className">;

export function SignOutButton({ variant = "secondary", className }: SignOutButtonProps) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant={variant}
      className={className}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        window.location.replace("/");
      }}
    >
      {authContent.account.signOut}
    </Button>
  );
}
