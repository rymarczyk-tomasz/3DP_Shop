"use client";

import { Plus } from "lucide-react";
import { useTransition } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { catalogContent } from "@/content/pl/catalog";
import { addToCart } from "@/lib/cart/actions";

type AddToCartIconButtonProps = { productId: string; productName: string; className?: string };

export function AddToCartIconButton({
  productId,
  productName,
  className,
}: AddToCartIconButtonProps) {
  const [isPending, startTransition] = useTransition();

  return (
    <IconButton
      variant="accent"
      label={catalogContent.product.addToCartNamed(productName)}
      disabled={isPending}
      className={className}
      onClick={() =>
        startTransition(async () => {
          await addToCart({ productId, quantity: 1 });
        })
      }
    >
      <Plus aria-hidden className="size-5" />
    </IconButton>
  );
}
