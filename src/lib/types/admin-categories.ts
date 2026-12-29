import type { AdminActionResult } from "@/lib/types/admin";
import type { CategoryFormInput } from "@/lib/validation/category-form";

// In the order of the shop's menu.
export type AdminCategoryRow = {
  id: string;
  // The state on the screen, for a deletion. See deleteCategory().
  version: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  showInNav: boolean;
  showOnHome: boolean;
  // Visible, hidden and drafts.
  products: number;
  deletedProducts: number;
};

// What decides whether the menu of the shop folds into "Sklep ▾".
export type AdminMenuCategory = Pick<AdminCategoryRow, "id" | "slug" | "name" | "showInNav">;

// A saved category opened in the form.
export type AdminCategoryFormData = {
  id: string;
  // Changes with every save, also one made from the list. See updateCategory().
  version: string;
  shopPath: string;
  values: CategoryFormInput;
};

export const categoryActionRefusals = [
  "not_found",
  "order_changed",
  "has_products",
  "successor_missing",
  "deletion_outdated",
  // Only from the form.
  "category_changed",
  "slug_taken",
  "slug_redirected",
  "photo_missing",
] as const;
export type CategoryActionRefusal = (typeof categoryActionRefusals)[number];

export type CategoryActionResult<T = null> = Promise<AdminActionResult<T, CategoryActionRefusal>>;
