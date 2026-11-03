"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { Button } from "@/components/ui/Button";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { addToCart } from "@/lib/cart/actions";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";

const { product } = catalogContent;

type PurchasePanelProps = { productId: string; maxQuantity: number };

type Feedback = { kind: "added"; quantity: number } | { kind: "error"; message: string } | null;

export function PurchasePanel({ productId, maxQuantity }: PurchasePanelProps) {
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [isPending, startTransition] = useTransition();
  const isAtLimit = quantity >= maxQuantity;

  function add() {
    startTransition(async () => {
      try {
        const result = await addToCart({ productId, quantity });
        if (result.ok) {
          setCartCount(result.itemCount);
          setFeedback({ kind: "added", quantity });
        } else {
          setFeedback({ kind: "error", message: cartErrorMessage(result) });
        }
      } catch {
        setFeedback({ kind: "error", message: cartContent.errors.server_error });
      }
    });
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper
          value={quantity}
          max={maxQuantity}
          onChange={setQuantity}
          labels={{
            decrease: product.decreaseQuantity,
            increase: product.increaseQuantity,
            quantity: product.quantity,
          }}
        />
        <Button
          size="lg"
          className="flex-1 basis-52 whitespace-nowrap"
          disabled={isPending}
          onClick={add}
        >
          {product.addToCart}
        </Button>
      </div>
      {isAtLimit && (
        <p className="mt-2 text-sm">
          <Link
            href={customOrderContent.path}
            className="inline-flex min-h-tap items-center text-accent-text underline"
          >
            {product.moreQuantity}
          </Link>
        </p>
      )}
      <div aria-live="polite" className="mt-3 empty:hidden">
        {feedback?.kind === "added" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-option bg-success-soft px-4 py-2 text-sm">
            <span className="flex items-center gap-2 font-semibold text-success">
              <Check aria-hidden className="size-5 shrink-0" />
              {cartContent.added.message(feedback.quantity)}
            </span>
            <Link
              href={cartContent.path}
              className="inline-flex min-h-tap items-center gap-1 font-semibold text-accent-text underline"
            >
              {cartContent.added.goToCart}
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
        )}
        {feedback?.kind === "error" && (
          <p role="alert" className="rounded-option bg-danger-soft px-4 py-3 text-sm text-danger">
            {feedback.message}
          </p>
        )}
      </div>
    </div>
  );
}
