import { Button } from "@/components/ui/Button";
import { checkoutContent } from "@/content/pl/checkout";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";

type MobileSubmitBarProps = { total: number; label: string; disabled: boolean; hidden: boolean };

// The total and the submit button at the bottom of a phone screen.
export function MobileSubmitBar({ total, label, disabled, hidden }: MobileSubmitBarProps) {
  return (
    <div
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface lg:hidden",
        "px-[max(1rem,env(safe-area-inset-left))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        hidden && "hidden",
      )}
    >
      <div className="mx-auto flex max-w-xl items-center gap-4">
        <p className="flex flex-col leading-tight">
          <span className="text-sm text-muted">{checkoutContent.summary.totalLabel}</span>
          <span className="font-display text-2xl">{formatPLN(total)}</span>
        </p>
        <Button type="submit" disabled={disabled} className="flex-1">
          {label}
        </Button>
      </div>
    </div>
  );
}
