import { catalogContent } from "@/content/pl/catalog";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import type { ResolvedPrice } from "@/lib/types/pricing";

const { price: priceContent } = catalogContent;

type PriceSize = "card" | "product";

export function CurrentPrice({ price, size }: { price: ResolvedPrice; size: PriceSize }) {
  return (
    <p>
      <span className="sr-only">{priceContent.current}</span>
      <span className={cn("font-display", size === "product" ? "text-5xl" : "text-2xl")}>
        {formatPLN(price.gross)}
      </span>
    </p>
  );
}

export function RegularPrice({ price, className }: { price: ResolvedPrice; className?: string }) {
  if (!price.isReduced) {
    return null;
  }
  return (
    <p className={cn("text-muted", className)}>
      <span className="sr-only">{priceContent.regular}</span>
      <s>{formatPLN(price.regularGross)}</s>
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
