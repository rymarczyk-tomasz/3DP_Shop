"use client";

import { useEffect } from "react";
import { authClient } from "@/lib/auth/client";

// After the account is deleted the server redirects here without a full page load, so the
// header's session check is asked again and shows "Zaloguj się".
export function SessionRefresh() {
  const { refetch } = authClient.useSession();
  useEffect(() => {
    void refetch();
  }, [refetch]);
  return null;
}
