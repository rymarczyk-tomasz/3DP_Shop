import { z } from "zod";
import { categoryFormContent } from "@/content/pl/category-form";
import {
  faqsField,
  optionalText,
  requiredText,
  richTextField,
  seoFields,
  slugField,
} from "@/lib/validation/form-fields";

// The category form and the quick changes of the category list.

const { errors } = categoryFormContent;

export const maxLongDescriptionLength = 10_000;

export const categoryFormSchema = z.object({
  name: requiredText(60, errors.name),
  slug: slugField,
  tileSubtitle: optionalText(60),
  description: optionalText(600),
  longDescription: richTextField(maxLongDescriptionLength),
  // Empty: no photo.
  imageUrl: optionalText(300),
  faqs: faqsField,
  showInNav: z.boolean(),
  showOnHome: z.boolean(),
  ...seoFields,
});

export type CategoryFormInput = z.input<typeof categoryFormSchema>;
export type CategoryFormData = z.output<typeof categoryFormSchema>;

export const categoryIdSchema = z.string().min(1).max(64);

const categorySchema = z.object({ categoryId: categoryIdSchema });

export const createCategorySchema = z.object({ category: categoryFormSchema });
export const updateCategorySchema = categorySchema.extend({
  // The state the form was opened with; see updateCategory().
  version: z.iso.datetime(),
  category: categoryFormSchema,
});
export const categoryVisibilitySchema = categorySchema.extend({
  place: z.enum(["showInNav", "showOnHome"]),
  visible: z.boolean(),
});
export const moveCategorySchema = categorySchema.extend({
  // The order on the admin's screen; see moveCategory().
  order: z.array(categoryIdSchema).min(1).max(500),
  to: z.number().int().min(0).max(499),
});
export const deleteCategorySchema = categorySchema.extend({
  successorId: categoryIdSchema,
  // The category the admin agreed to delete; see deleteCategory().
  version: z.iso.datetime(),
});
