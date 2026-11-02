import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import type { ResolvedPrice } from "@/lib/types/pricing";

const { price: priceContent } = catalogContent;

type PriceSize = "card" | "product";

export function PriceAmounts({ price, size }: { price: ResolvedPrice; size: PriceSize }) {
  const isProduct = size === "product";

  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="sr-only">{priceContent.current}</span>
      <span className={cn("font-display", isProduct ? "text-5xl" : "text-2xl")}>
        {formatPLN(price.gross)}
      </span>
      {price.isReduced && (
        <span className={cn("text-muted", isProduct ? "text-lg" : "text-sm")}>
          <span className="sr-only">{priceContent.regular}</span>
          <s>{formatPLN(price.regularGross)}</s>
        </span>
      )}
    </p>
  );
}

export function OmnibusNote({ price, className }: { price: ResolvedPrice; className?: string }) {
  if (price.lowestPrice30dGross === null) {
    return null;
  }
  return (
    <p className={cn("text-muted", className)}>
      {priceContent.omnibus(formatPLN(price.lowestPrice30dGross))}
    </p>
  );
}
