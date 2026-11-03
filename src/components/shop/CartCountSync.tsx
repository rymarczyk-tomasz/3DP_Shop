"use client";

import { useEffect } from "react";
import { setCartCount } from "@/lib/cart/use-cart-count";

// The cart page knows the exact count, so it corrects the header badge after every render.
export function CartCountSync({ count }: { count: number }) {
  useEffect(() => {
    setCartCount(count);
  }, [count]);
  return null;
}
