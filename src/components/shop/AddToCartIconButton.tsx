"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { addToCart } from "@/lib/cart/actions";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import { cn } from "@/lib/cn";

type AddToCartIconButtonProps = { productId: string; productName: string; className?: string };

type Feedback = { kind: "added" } | { kind: "error"; message: string } | null;

const feedbackMs = 4000;

export function AddToCartIconButton({
  productId,
  productName,
  className,
}: AddToCartIconButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), feedbackMs);
    return () => clearTimeout(timer);
  }, [feedback]);

  function add() {
    startTransition(async () => {
      try {
        const result = await addToCart({ productId, quantity: 1 });
        if (result.ok) {
          setCartCount(result.itemCount);
          setFeedback({ kind: "added" });
        } else {
          setFeedback({ kind: "error", message: cartErrorMessage(result) });
        }
      } catch {
        setFeedback({ kind: "error", message: cartContent.errors.server_error });
      }
    });
  }

  return (
    <div className={cn("relative", className)}>
      <IconButton
        variant="accent"
        label={catalogContent.product.addToCartNamed(productName)}
        disabled={isPending}
        onClick={add}
      >
        {feedback?.kind === "added" ? (
          <Check aria-hidden className="size-5" />
        ) : (
          <Plus aria-hidden className="size-5" />
        )}
      </IconButton>
      <div
        aria-live="polite"
        className="absolute right-0 bottom-full z-20 mb-2 w-max max-w-56 empty:hidden"
      >
        {feedback?.kind === "added" && (
          <p className="rounded-option bg-inverse px-3 py-2 text-[13px] text-on-inverse shadow-lg">
            {cartContent.added.message(1)}{" "}
            <Link
              href={cartContent.path}
              className="inline-flex min-h-tap items-center font-semibold underline"
            >
              {cartContent.added.goToCart}
            </Link>
          </p>
        )}
        {feedback?.kind === "error" && (
          <p
            role="alert"
            className="rounded-option bg-danger-soft px-3 py-2 text-[13px] text-danger shadow-lg"
          >
            {feedback.message}
          </p>
        )}
      </div>
    </div>
  );
}
