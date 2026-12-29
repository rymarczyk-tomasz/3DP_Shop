import type { UseFormReturn } from "react-hook-form";
import type { ProductFormData, ProductFormInput } from "@/lib/validation/product-form";

export type ProductFormApi = UseFormReturn<ProductFormInput, unknown, ProductFormData>;

export type FormSectionProps = { form: ProductFormApi };
