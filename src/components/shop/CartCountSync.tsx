"use client";

import { useEffect } from "react";
import { setCartCount } from "@/lib/cart/use-cart-count";

// The cart and the order page know the exact count, so they correct the header badge after every render.
export function CartCountSync({ count }: { count: number }) {
  useEffect(() => {
    setCartCount(count);
  }, [count]);
  return null;
}
