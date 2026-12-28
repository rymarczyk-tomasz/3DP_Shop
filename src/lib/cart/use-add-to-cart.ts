"use client";

import { useCallback, useState, useTransition } from "react";
import { cartContent } from "@/content/pl/cart";
import { addToCart } from "@/lib/cart/actions";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";

type Feedback = { kind: "added"; quantity: number } | { kind: "error"; message: string };

// Adds a product to the cart and keeps the answer to show next to the button.
export function useAddToCart(productId: string) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const clearFeedback = useCallback(() => setFeedback(null), []);

  function add(quantity: number) {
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

  return { isPending, feedback, add, clearFeedback };
}
