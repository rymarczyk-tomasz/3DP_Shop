import { cn } from "@/lib/cn";

// A filter pill (docs/DESIGN.md, section 4): a button or a link, whichever does the filtering.
export function filterPillStyles(isActive: boolean) {
  return cn(
    "inline-flex min-h-tap items-center rounded-full px-4 text-sm font-semibold",
    isActive ? "bg-accent text-on-accent" : "border border-border-strong text-text",
  );
}
