"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cartContent } from "@/content/pl/cart";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import type { CartActionResult, DiscountActionResult } from "@/lib/types/cart";

type Action = () => Promise<CartActionResult | DiscountActionResult>;

// Runs one change of the open cart at a time, updates the header badge and loads the cart again,
// also after a refusal, which may come from a cart changed in another tab.
export function useCartAction() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: Action, onSuccess?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setCartCount(result.itemCount);
          onSuccess?.();
        } else {
          setError(cartErrorMessage(result));
        }
      } catch {
        setError(cartContent.errors.server_error);
      }
      router.refresh();
    });
  }

  return { isPending, error, run };
}
