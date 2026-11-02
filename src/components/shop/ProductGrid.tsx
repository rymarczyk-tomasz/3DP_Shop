import { ProductCard, type ProductHeadingLevel } from "@/components/shop/ProductCard";
import type { CatalogProduct } from "@/lib/types/catalog";
import { productGridClasses, productGridItemClasses } from "./product-grid-styles";

type ProductGridProps = {
  products: readonly CatalogProduct[];
  headingLevel?: ProductHeadingLevel;
  preloadCount?: number;
};

export function ProductGrid({ products, headingLevel, preloadCount = 0 }: ProductGridProps) {
  return (
    <ul className={productGridClasses}>
      {products.map((product, index) => (
        <li key={product.id} className={productGridItemClasses}>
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
