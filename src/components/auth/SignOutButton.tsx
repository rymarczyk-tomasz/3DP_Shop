"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="secondary"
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
