import { ProductCard, type ProductHeadingLevel } from "@/components/shop/ProductCard";
import type { CatalogProduct } from "@/lib/types/catalog";

export const productGridClasses = "grid grid-cols-2 gap-4 lg:grid-cols-4";

type ProductGridProps = {
  products: readonly CatalogProduct[];
  headingLevel?: ProductHeadingLevel;
  preloadCount?: number;
};

export function ProductGrid({ products, headingLevel, preloadCount = 0 }: ProductGridProps) {
  return (
    <ul className={productGridClasses}>
      {products.map((product, index) => (
        <li key={product.id}>
          <ProductCard
            product={product}
            headingLevel={headingLevel}
            preloadImage={index < preloadCount}
          />
        </li>
      ))}
    </ul>
  );
}
