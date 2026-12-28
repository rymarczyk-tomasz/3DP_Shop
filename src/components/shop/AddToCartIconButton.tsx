"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { useAddToCart } from "@/lib/cart/use-add-to-cart";
import { cn } from "@/lib/cn";

type AddToCartIconButtonProps = { productId: string; productName: string; className?: string };

const feedbackMs = 4000;

export function AddToCartIconButton({
  productId,
  productName,
  className,
}: AddToCartIconButtonProps) {
  const { isPending, feedback, add, clearFeedback } = useAddToCart(productId);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(clearFeedback, feedbackMs);
    return () => clearTimeout(timer);
  }, [feedback, clearFeedback]);

  return (
    <div className={cn("relative", className)}>
      <IconButton
        variant="accent"
        label={catalogContent.product.addToCartNamed(productName)}
        disabled={isPending}
        onClick={() => add(1)}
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
            {cartContent.added.message(feedback.quantity)}{" "}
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
