import type { CategoryFormInput } from "@/lib/validation/category-form";

// A category the form accepts, as typed in.
export const categoryInput = (changes: Partial<CategoryFormInput> = {}): CategoryFormInput => ({
  name: "Kategoria testowa",
  slug: "",
  tileSubtitle: "",
  description: "",
  longDescription: null,
  imageUrl: "",
  faqs: [],
  showInNav: true,
  showOnHome: true,
  seoTitle: "",
  seoDescription: "",
  ...changes,
});
