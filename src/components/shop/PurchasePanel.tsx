"use client";

import { Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { addToCart } from "@/lib/cart/actions";

const { product } = catalogContent;

type PurchasePanelProps = { productId: string; maxQuantity: number };

export function PurchasePanel({ productId, maxQuantity }: PurchasePanelProps) {
  const [quantity, setQuantity] = useState(1);
  const [isPending, startTransition] = useTransition();
  const isAtLimit = quantity >= maxQuantity;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-full bg-bg p-1">
          <IconButton
            variant="ghost"
            label={product.decreaseQuantity}
            disabled={quantity <= 1}
            onClick={() => setQuantity(quantity - 1)}
          >
            <Minus aria-hidden className="size-5" />
          </IconButton>
          <output aria-label={product.quantity} className="w-8 text-center font-bold">
            {quantity}
          </output>
          <IconButton
            variant="ghost"
            label={product.increaseQuantity}
            disabled={isAtLimit}
            onClick={() => setQuantity(quantity + 1)}
          >
            <Plus aria-hidden className="size-5" />
          </IconButton>
        </div>
        <Button
          size="lg"
          className="flex-1 basis-52 whitespace-nowrap"
          disabled={isPending}
          onClick={() =>
            startTransition(async () => {
              await addToCart({ productId, quantity });
            })
          }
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
    </div>
  );
}
