import type { ScheduledSale, StoredPriceRange } from "@/lib/types/pricing";
import type { ProductFormInput } from "@/lib/validation/product-form";

// A saved product opened in the form.
export type AdminProductFormData = {
  id: string;
  deleted: boolean;
  // Changes with every save, also one made from the list. See updateProduct().
  version: string;
  // Customers have already seen it, so it has a price history and a changed address redirects.
  published: boolean;
  // The address in the shop, or null when the product is not visible there.
  shopPath: string | null;
  values: ProductFormInput;
  // Without a promotion that is over.
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  priceRanges: StoredPriceRange[];
  // All that run or are planned, because the category may change in the form.
  scheduledSales: ScheduledSale[];
  // The moment all of this was read; the preview of a promotion counts from it.
  readAt: Date;
};

export type AdminCategoryChoice = { id: string; name: string };
