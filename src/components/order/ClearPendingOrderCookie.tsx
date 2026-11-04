"use client";

import { useEffect } from "react";
import { clearPendingOrderCookie } from "@/lib/orders/actions";

// The remembered order is paid, cancelled or past its deadline. Server Components cannot
// change cookies, so the page removes it once it has rendered.
export function ClearPendingOrderCookie() {
  useEffect(() => {
    clearPendingOrderCookie().catch(() => {
      // Harmless: the next visit tries again, and the cookie expires within 24 h anyway.
    });
  }, []);
  return null;
}
