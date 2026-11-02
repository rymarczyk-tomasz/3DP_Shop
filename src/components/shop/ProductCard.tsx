import Image from "next/image";
import Link from "next/link";
import { AddToCartIconButton } from "@/components/shop/AddToCartIconButton";
import { CurrentPrice, OmnibusNote, RegularPrice } from "@/components/shop/ProductPrice";
import { ProductBadge } from "@/components/ui/Badge";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import type { CatalogProduct } from "@/lib/types/catalog";

export type ProductHeadingLevel = "h2" | "h3";

type ProductCardProps = {
  product: CatalogProduct;
  headingLevel?: ProductHeadingLevel;
  preloadImage?: boolean;
};

export function ProductCard({
  product,
  headingLevel: Heading = "h3",
  preloadImage,
}: ProductCardProps) {
  return (
    <article className="relative row-span-4 grid grid-cols-[minmax(0,1fr)] grid-rows-subgrid gap-y-0 rounded-card bg-surface p-3.5">
      <div className="relative mb-3 aspect-square overflow-hidden rounded-media bg-surface-2">
        {product.image ? (
          <Image
            src={product.image.url}
            alt={product.image.alt}
            fill
            sizes="(min-width: 1024px) 25vw, 50vw"
            preload={preloadImage}
            className="object-cover"
          />
        ) : (
          <ImagePlaceholder className="absolute inset-0" />
        )}
        {product.badgeKind && (
          <span className="absolute top-2 left-2">
            <ProductBadge kind={product.badgeKind} />
          </span>
        )}
      </div>
      <Heading className="mb-2 text-[15px] font-semibold">
        {/* The link covers the whole card, and the button sits above it. */}
        <Link href={`/produkt/${product.slug}`} className="after:absolute after:inset-0">
          {product.name}
        </Link>
      </Heading>
      <div className="flex items-center justify-between gap-2 self-end">
        <CurrentPrice price={product.price} size="card" />
        {!product.salesPaused && (
          <AddToCartIconButton
            productId={product.id}
            productName={product.name}
            className="relative z-10"
          />
        )}
      </div>
      <div>
        <RegularPrice price={product.price} className="mt-1 text-sm" />
        <OmnibusNote price={product.price} className="text-[13px]" />
      </div>
    </article>
  );
}
