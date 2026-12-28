import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/Heading";
import { authContent } from "@/content/pl/auth";
import { cn } from "@/lib/cn";

const { tabs, benefits } = authContent;

// The sign-in and sign-up pages (docs/design/screens/10-logowanie.png): the form card with the
// two tabs and the "Co daje konto?" card. The tabs are links, since each form has its own URL.
export function AuthShell({
  active,
  children,
}: {
  active: "signIn" | "signUp" | null;
  children: ReactNode;
}) {
  return (
    <div className="page-shell py-8 md:py-16">
      <div className="mx-auto grid max-w-5xl items-start gap-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="space-y-6 md:p-10">
          {active && (
            <nav aria-label={tabs.label} className="grid grid-cols-2 rounded-full bg-bg p-1.5">
              {(["signIn", "signUp"] as const).map((tab) => (
                <Link
                  key={tab}
                  href={tab === "signIn" ? "/logowanie" : "/rejestracja"}
                  aria-current={active === tab ? "page" : undefined}
                  className={cn(
                    "flex min-h-tap items-center justify-center rounded-full font-semibold",
                    active === tab
                      ? "bg-accent-ui text-on-accent-ui"
                      : "text-text hover:bg-surface-2",
                  )}
                >
                  {tabs[tab]}
                </Link>
              ))}
            </nav>
          )}
          {children}
        </Card>
        <Card className="space-y-5 md:p-10">
          <SectionHeading>{benefits.heading}</SectionHeading>
          <ol className="space-y-3">
            {benefits.items.map((item, index) => (
              <li key={item} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft font-semibold text-accent-soft-text"
                >
                  {index + 1}
                </span>
                {item}
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted">{benefits.guest}</p>
        </Card>
      </div>
    </div>
  );
}
