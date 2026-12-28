import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { mainContentId, SkipLink } from "./SkipLink";

type FocusedLayoutProps = {
  header: ReactNode;
  // Sets --sticky-offset to the height of the header.
  className: string;
  children: ReactNode;
};

// The short layout without the shop's menu and footer: checkout, signing in and the 2FA setup.
export function FocusedLayout({ header, className, children }: FocusedLayoutProps) {
  return (
    <div className={cn("flex min-h-dvh flex-col", className)}>
      <SkipLink />
      {header}
      <main id={mainContentId} tabIndex={-1} className="flex-1 pb-safe">
        {children}
      </main>
    </div>
  );
}
