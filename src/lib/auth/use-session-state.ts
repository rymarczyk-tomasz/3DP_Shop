"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

// Whether the browser has a session. The static layouts read no cookies, so the server HTML
// always shows the signed-out version first.
export function useSignedIn(): boolean {
  const { data } = authClient.useSession();
  return Boolean(data?.user);
}

// Ends the session and leaves for the home page with a full load.
export function useSignOut() {
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    await authClient.signOut();
    window.location.replace("/");
  }

  return { pending, signOut };
}
