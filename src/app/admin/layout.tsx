import type { Metadata } from "next";
import type { ReactNode } from "react";

// Shared by the panel and the 2FA setup page; each has its own layout below.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return children;
}
