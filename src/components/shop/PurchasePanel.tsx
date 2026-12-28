"use client";

import { ArrowRight, Check } from "lucide-react";
import { useState } from "react";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextLink } from "@/components/ui/TextLink";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { useAddToCart } from "@/lib/cart/use-add-to-cart";

const { product } = catalogContent;

type PurchasePanelProps = { productId: string; maxQuantity: number };

export function PurchasePanel({ productId, maxQuantity }: PurchasePanelProps) {
  const [quantity, setQuantity] = useState(1);
  const { isPending, feedback, add } = useAddToCart(productId);
  const isAtLimit = quantity >= maxQuantity;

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
          onClick={() => add(quantity)}
        >
          {product.addToCart}
        </Button>
      </div>
      {isAtLimit && (
        <p className="mt-2 text-sm">
          <TextLink href={customOrderContent.path}>{product.moreQuantity}</TextLink>
        </p>
      )}
      <div aria-live="polite" className="mt-3 empty:hidden">
        {feedback?.kind === "added" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-option bg-success-soft px-4 py-2 text-sm">
            <span className="flex items-center gap-2 font-semibold text-success">
              <Check aria-hidden className="size-5 shrink-0" />
              {cartContent.added.message(feedback.quantity)}
            </span>
            <TextLink href={cartContent.path} className="gap-1 font-semibold">
              {cartContent.added.goToCart}
              <ArrowRight aria-hidden className="size-4" />
            </TextLink>
          </div>
        )}
        {feedback?.kind === "error" && <FormAlert tone="error">{feedback.message}</FormAlert>}
      </div>
    </div>
  );
}
