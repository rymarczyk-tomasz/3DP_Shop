"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { fieldControlStyles } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { cartContent } from "@/content/pl/cart";
import { applyDiscountCode, removeDiscountCode } from "@/lib/cart/actions";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import { cn } from "@/lib/cn";
import type { CartActionResult, DiscountActionResult } from "@/lib/types/cart";
import { useHydrated } from "@/lib/use-hydrated";

const { discountCode: content } = cartContent;

type DiscountCodeFormProps = {
  // The code stored on the cart, and why it no longer applies when it does not.
  storedCode: string | null;
  storedRejection: string | null;
};

export function DiscountCodeForm({ storedCode, storedRejection }: DiscountCodeFormProps) {
  const router = useRouter();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // The field stays uncontrolled, so a code typed before hydration is kept. The button waits for
  // hydration, otherwise the browser would submit the form natively with the code in the URL.
  const isHydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<CartActionResult | DiscountActionResult>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setCartCount(result.itemCount);
          formRef.current?.reset();
        } else {
          setError(cartErrorMessage(result));
        }
      } catch {
        setError(cartContent.errors.server_error);
      }
      router.refresh();
    });
  }

  const message = error ?? storedRejection;

  return (
    <div className="space-y-2">
      <form
        ref={formRef}
        className="space-y-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          const code = new FormData(event.currentTarget).get("code");
          if (typeof code === "string" && code.trim()) run(() => applyDiscountCode({ code }));
        }}
      >
        <label htmlFor={inputId} className="text-sm font-semibold">
          {content.label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={32}
            aria-invalid={message ? true : undefined}
            aria-describedby={message ? `${inputId}-message` : `${inputId}-hint`}
            className={cn(fieldControlStyles, "h-12 min-w-0 flex-1 font-mono uppercase")}
          />
          <Button type="submit" variant="secondary" disabled={!isHydrated || isPending}>
            {content.apply}
          </Button>
        </div>
        <p id={`${inputId}-hint`} className="text-[13px] text-muted">
          {content.oneCodeNote}
        </p>
      </form>

      <div aria-live="polite" className="space-y-2 empty:hidden">
        {message && (
          <p id={`${inputId}-message`} role="alert" className="text-sm text-danger">
            {message}
          </p>
        )}
        {storedCode && (
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-option py-1 pr-1 pl-4 text-sm",
              storedRejection ? "bg-surface-2 text-muted" : "bg-success-soft text-success",
            )}
          >
            <span className={cn("font-semibold", storedRejection && "line-through")}>
              {storedRejection ? storedCode : content.applied(storedCode)}
            </span>
            <IconButton
              variant="ghost"
              label={content.remove(storedCode)}
              disabled={isPending}
              onClick={() => run(() => removeDiscountCode())}
            >
              <X aria-hidden className="size-5" />
            </IconButton>
          </div>
        )}
      </div>
    </div>
  );
}
