"use client";

import { usePathname } from "next/navigation";
import { layoutContent } from "@/content/pl/layout";
import { cn } from "@/lib/cn";

const { checkout } = layoutContent;

// null for a page of an order placed long ago, such as the withdrawal.
function currentStep(pathname: string): number | null {
  if (/^\/zamowienie\/[^/]+\/./.test(pathname)) return null;
  if (pathname.startsWith("/zamowienie")) return 2;
  if (pathname.startsWith("/kasa")) return 1;
  return 0;
}

export function CheckoutSteps() {
  const current = currentStep(usePathname());
  if (current === null) return null;

  return (
    <ol aria-label={checkout.stepsLabel} className="flex items-center justify-center gap-2">
      {checkout.steps.map((step, index) => (
        <li
          key={step.label}
          aria-current={index === current ? "step" : undefined}
          className={cn(
            "rounded-full px-3 py-2 text-[13px] font-semibold whitespace-nowrap sm:px-4",
            index === current ? "bg-accent text-on-accent" : "bg-surface text-muted",
          )}
        >
          {index + 1} · <span className="sm:hidden">{step.shortLabel}</span>
          <span className="hidden sm:inline">{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
