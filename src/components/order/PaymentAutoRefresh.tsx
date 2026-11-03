"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const intervalMs = 3_000;
// After this the page stops polling and offers a retry instead.
const giveUpMs = 3 * 60 * 1000;
const slowMs = 60 * 1000;

type PaymentAutoRefreshProps = {
  startedAt: string;
  slowMessage: string;
  // Shown only once the confirmation is slow, so a customer does not pay twice in a hurry.
  children: ReactNode;
};

// Re-renders the server page while a payment confirmation is on its way. The page itself reads
// the status, so no status endpoint is needed.
export function PaymentAutoRefresh({ startedAt, slowMessage, children }: PaymentAutoRefreshProps) {
  const router = useRouter();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const started = new Date(startedAt).getTime();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - started;
      setSlow(elapsed > slowMs);
      if (elapsed > giveUpMs) {
        window.clearInterval(timer);
        return;
      }
      router.refresh();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [router, startedAt]);

  return slow ? (
    <>
      <p role="status" className="text-sm text-muted">
        {slowMessage}
      </p>
      {children}
    </>
  ) : null;
}
