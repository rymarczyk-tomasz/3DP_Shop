"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { DispatchTime } from "@/components/shop/DispatchTime";
import { QuantityStepper } from "@/components/shop/QuantityStepper";
import { ProductBadge } from "@/components/ui/Badge";
import { CoverImage } from "@/components/ui/CoverImage";
import { IconButton } from "@/components/ui/IconButton";
import { TextLink } from "@/components/ui/TextLink";
import { cartContent } from "@/content/pl/cart";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent } from "@/content/pl/legal";
import { removeFromCart, updateCartQuantity } from "@/lib/cart/actions";
import { useCartAction } from "@/lib/cart/use-cart-action";
import { formatPLN } from "@/lib/money";
import type { CartLineTotal } from "@/lib/types/cart";

const { line: content } = cartContent;

export function CartLineItem({ line }: { line: CartLineTotal }) {
  const { isPending, error, run } = useCartAction();
  const isAtLimit = line.quantity >= line.maxQuantityPerOrder;

  return (
    <li
      aria-busy={isPending}
      className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-card bg-surface p-3.5 sm:grid-cols-[96px_minmax(0,1fr)_auto] sm:items-center"
    >
      <div className="relative row-span-2 aspect-square overflow-hidden rounded-media bg-surface-2 sm:row-span-1">
        <CoverImage image={line.image} sizes="96px" />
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
        {/* One group, so the bin never ends up alone in a row on a narrow phone. */}
        <div className="flex grow items-center justify-between gap-3 sm:grow-0">
          <div className="sm:text-right">
            <p className="font-display text-2xl leading-none">{formatPLN(line.lineTotalGross)}</p>
            {line.promotionDiscountGross > 0 && (
              <p className="text-[13px] text-success">
                {content.bundle(formatPLN(line.promotionDiscountGross))}
              </p>
            )}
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
      </div>

      {(isAtLimit && !line.salesPaused) || error ? (
        <div aria-live="polite" className="col-span-full space-y-1 text-sm">
          {isAtLimit && !line.salesPaused && (
            <TextLink href={customOrderContent.path}>
              {catalogContent.product.moreQuantity}
            </TextLink>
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
