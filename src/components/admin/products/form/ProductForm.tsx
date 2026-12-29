"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { FaqFields } from "@/components/admin/form/FaqFields";
import { SeoSection } from "@/components/admin/form/SeoSection";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { StatusLine } from "@/components/ui/StatusLine";
import { adminPaths } from "@/content/pl/admin";
import { productActionErrors } from "@/content/pl/admin-products";
import { productFormContent as content } from "@/content/pl/product-form";
import { createProduct, deleteProduct, updateProduct } from "@/lib/admin/product-actions";
import { productEditPath } from "@/lib/admin/product-paths";
import type { ProductActionRefusal } from "@/lib/types/admin-products";
import type { AdminCategoryChoice, AdminProductFormData } from "@/lib/types/product-form";
import {
  productFormSchema,
  type ProductFormData,
  type ProductFormInput,
} from "@/lib/validation/product-form";
import { BasicsSection } from "./BasicsSection";
import { PhotosSection } from "./PhotosSection";
import { PriceSection } from "./PriceSection";
import { PublicationSection } from "./PublicationSection";
import { SafetySection } from "./SafetySection";
import { ShippingSection } from "./ShippingSection";
import { SpecificationSection } from "./SpecificationSection";

const emptyProduct: ProductFormInput = {
  name: "",
  slug: "",
  description: null,
  photos: [],
  fitsText: "",
  material: "",
  color: "",
  mounting: "",
  dimensions: "",
  safetyWarnings: "",
  safetyInfo: "",
  faqs: [],
  status: "DRAFT",
  categoryId: "",
  featured: false,
  badge: "",
  price: "",
  vatRate: "23",
  sale: { enabled: false, price: "", from: "", to: "" },
  availability: "READY",
  leadTimeDays: "",
  salesPaused: false,
  maxQuantityPerOrder: "10",
  sku: "",
  weightGrams: "",
  parcelSize: "A",
  googleFeedExcluded: false,
  seoTitle: "",
  seoDescription: "",
};

// Refusals that belong to one field.
const fieldOfRefusal: Partial<Record<ProductActionRefusal, "slug" | "sku" | "categoryId">> = {
  slug_taken: "slug",
  slug_deleted: "slug",
  slug_redirected: "slug",
  sku_taken: "sku",
  sku_deleted: "sku",
  category_missing: "categoryId",
};

type ProductFormProps = {
  // Null adds a new one.
  product: AdminProductFormData | null;
  categories: readonly AdminCategoryChoice[];
  // Nobody entered the producer in the settings yet.
  producerMissing: boolean;
  // The page was opened right after the product was added.
  justAdded?: boolean;
};

export function ProductForm({
  product,
  categories,
  producerMissing,
  justAdded = false,
}: ProductFormProps) {
  const form = useForm<ProductFormInput, unknown, ProductFormData>({
    resolver: zodResolver(productFormSchema),
    mode: "onTouched",
    defaultValues: product?.values ?? emptyProduct,
  });
  const [uploading, setUploading] = useState(false);
  const deletion = useAdminAction(productActionErrors);
  const published = product?.published ?? false;
  const save = useSaveForm({
    form,
    version: product?.version ?? null,
    added: justAdded ? content.added : null,
    errors: productActionErrors,
    fieldOf: fieldOfRefusal,
    staleRefusal: "product_changed",
    create: async (values) => {
      const result = await createProduct({ product: values });
      if (!result.ok) return result;
      return { ok: true, data: { href: `${productEditPath(result.data.productId)}?dodano=1` } };
    },
    update: (values, version) =>
      updateProduct({ productId: product?.id, version, product: values }),
  });

  return (
    <EditForm
      save={save}
      title={product ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.products, label: content.back }}
      addLabel={content.add}
      shopPath={product?.shopPath ?? null}
      uploading={uploading}
      busy={deletion.pending}
      main={
        <>
          <BasicsSection form={form} published={published} />
          <PhotosSection form={form} uploading={uploading} onUploading={setUploading} />
          <SpecificationSection form={form} />
          <SafetySection form={form} producerMissing={producerMissing} />
          <FaqFields form={form} empty={content.faqEmpty} />
        </>
      }
      side={
        <>
          <PublicationSection form={form} categories={categories} published={published} />
          <PriceSection form={form} product={product} />
          <ShippingSection form={form} />
          <SeoSection form={form} texts={content.seo}>
            <Checkbox
              label={content.seo.googleFeedExcluded}
              {...form.register("googleFeedExcluded")}
            />
          </SeoSection>
          {product && (
            <>
              <Button
                variant="danger"
                disabled={deletion.pending}
                onClick={() =>
                  deletion.run(
                    () => deleteProduct({ productId: product.id }),
                    () => "",
                  )
                }
              >
                {content.delete}
              </Button>
              {deletion.message?.failed && (
                <StatusLine status={{ ok: false, text: deletion.message.text }} />
              )}
            </>
          )}
        </>
      }
    />
  );
}
