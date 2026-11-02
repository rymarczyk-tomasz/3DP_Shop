"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { layoutContent } from "@/content/pl/layout";
import { useCartCount } from "@/lib/cart/use-cart-count";

export function CartButton() {
  const count = useCartCount();

  return (
    <Link
      href="/koszyk"
      aria-label={layoutContent.header.cart(count)}
      className="inline-flex h-tap min-w-tap items-center justify-center gap-2 rounded-full bg-accent px-3 font-bold text-on-accent hover:brightness-110 lg:px-5"
    >
      <ShoppingCart aria-hidden className="size-5" />
      <span>{count}</span>
    </Link>
  );
}
