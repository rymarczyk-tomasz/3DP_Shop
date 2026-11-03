"use client";

import { Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DispatchTime } from "@/components/shop/DispatchTime";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { ProductBadge } from "@/components/ui/Badge";
import { IconButton } from "@/components/ui/IconButton";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { removeFromCart, updateCartQuantity } from "@/lib/cart/actions";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import { formatPLN } from "@/lib/money";
import type { CartActionResult, CartLineTotal } from "@/lib/types/cart";

const { line: content } = cartContent;

export function CartLineItem({ line }: { line: CartLineTotal }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<CartActionResult>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setCartCount(result.itemCount);
        } else {
          setError(cartErrorMessage(result));
        }
      } catch {
        setError(cartContent.errors.server_error);
      }
      router.refresh();
    });
  }

  const isAtLimit = line.quantity >= line.maxQuantityPerOrder;

  return (
    <li
      aria-busy={isPending}
      className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-card bg-surface p-3.5 sm:grid-cols-[96px_minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="relative row-span-2 aspect-square overflow-hidden rounded-media bg-surface-2 sm:row-span-1">
        {line.image ? (
          <Image
            src={line.image.url}
            alt={line.image.alt}
            fill
            sizes="96px"
            className="object-cover"
          />
        ) : (
          <ImagePlaceholder className="absolute inset-0" />
        )}
      </div>

      <div className="min-w-0 space-y-1">
        <Link href={`/produkt/${line.slug}`} className="font-semibold hover:underline">
          {line.name}
        </Link>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
          {content.unitPrice(formatPLN(line.unitGross))}
          {line.isReduced && <ProductBadge kind="SALE" />}
        </p>
        <DispatchTime
          availability={line.availability}
          dispatchDays={line.dispatchDays}
          salesPaused={line.salesPaused}
        />
        {line.salesPaused && (
          <p className="rounded-option bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
            {content.paused}
          </p>
        )}
        {line.overLimit && (
          <p className="text-sm font-semibold text-danger">
            {content.overLimit(line.maxQuantityPerOrder)}
          </p>
        )}
      </div>

      <div className="col-start-2 flex flex-wrap items-center justify-between gap-3 sm:col-start-3 sm:flex-nowrap">
        {!line.salesPaused && (
          <QuantityStepper
            value={line.quantity}
            max={line.maxQuantityPerOrder}
            disabled={isPending}
            onChange={(quantity) =>
              run(() => updateCartQuantity({ productId: line.productId, quantity }))
            }
            labels={{
              decrease: content.decrease(line.name),
              increase: content.increase(line.name),
              quantity: content.quantity(line.name),
            }}
          />
        )}
        <div className="text-right">
          <p className="font-display text-2xl leading-none">{formatPLN(line.lineTotalGross)}</p>
          {line.codeDiscountGross > 0 && (
            <p className="text-[13px] text-success">
              {content.discount(formatPLN(line.codeDiscountGross))}
            </p>
          )}
        </div>
        <IconButton
          label={content.remove(line.name)}
          disabled={isPending}
          onClick={() => run(() => removeFromCart({ productId: line.productId }))}
        >
          <Trash2 aria-hidden className="size-5" />
        </IconButton>
      </div>

      {(isAtLimit && !line.salesPaused) || error ? (
        <div aria-live="polite" className="col-span-full space-y-1 text-sm">
          {isAtLimit && !line.salesPaused && (
            <Link
              href={customOrderContent.path}
              className="inline-flex min-h-tap items-center text-accent-text underline"
            >
              {catalogContent.product.moreQuantity}
            </Link>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
        </div>
      ) : null}
    </li>
  );
}
