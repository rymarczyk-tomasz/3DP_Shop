"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { BackLink } from "@/components/shop/BackLink";
import { Button } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Heading";
import { StatusLine, type FormStatus } from "@/components/ui/StatusLine";
import { NewTabLink } from "@/components/ui/TextLink";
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
import { FaqFields } from "./FaqFields";
import { PhotosSection } from "./PhotosSection";
import { PriceSection } from "./PriceSection";
import { PublicationSection } from "./PublicationSection";
import { SeoSection } from "./SeoSection";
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
  // The page was opened right after the product was added.
  justAdded?: boolean;
};

export function ProductForm({ product, categories, justAdded = false }: ProductFormProps) {
  const router = useRouter();
  const form = useForm<ProductFormInput, unknown, ProductFormData>({
    resolver: zodResolver(productFormSchema),
    mode: "onTouched",
    defaultValues: product?.values ?? emptyProduct,
  });
  const { isDirty } = form.formState;
  const [saving, setSaving] = useState(false);
  // What gets the focus once the fields can be used again.
  const focusAfterSave = useRef<(() => void) | null>(null);
  // The state this form was opened with, or last saved. Not the one from the props: those are
  // read again after every action and would hide a change made elsewhere.
  const [version, setVersion] = useState(product?.version ?? null);
  const [uploading, setUploading] = useState(false);
  const [stale, setStale] = useState(false);
  const [status, setStatus] = useState<FormStatus | null>(
    justAdded ? { ok: true, text: content.added } : null,
  );
  const deletion = useAdminAction(productActionErrors);
  const published = product?.published ?? false;

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  useEffect(() => {
    if (saving) return;
    focusAfterSave.current?.();
    focusAfterSave.current = null;
  }, [saving]);

  async function submit() {
    const focused = document.activeElement;
    focusAfterSave.current = () => {
      if (document.activeElement !== document.body) return;
      // By name: the fields of a list are new elements after the save.
      if (focused instanceof HTMLInputElement)
        form.setFocus(focused.name as FieldPath<ProductFormInput>);
      else if (focused instanceof HTMLElement) focused.focus();
    };
    setSaving(true);
    const leaving = await send();
    // A new product opens on its own page, and the form it was added with stays closed until then.
    if (!leaving) setSaving(false);
  }

  // True when another page opens now.
  async function send(): Promise<boolean> {
    setStatus(null);
    setStale(false);
    // What was typed in; the server reads it with the same schema.
    const values = form.getValues();
    if (!product || !version) {
      const result = await createProduct({ product: values }).catch(() => null);
      if (!result?.ok) return showRefusal(result?.error ?? "server_error");
      form.reset(values);
      router.replace(`${productEditPath(result.data.productId)}?dodano=1`);
      return true;
    }
    const result = await updateProduct({
      productId: product.id,
      version,
      product: values,
    }).catch(() => null);
    if (!result?.ok) return showRefusal(result?.error ?? "server_error");
    setVersion(result.data.version);
    form.reset({ ...values, slug: result.data.slug });
    setStatus({ ok: true, text: content.saved });
    return false;
  }

  function showRefusal(error: keyof typeof productActionErrors) {
    const message = productActionErrors[error];
    const field = fieldOfRefusal[error as ProductActionRefusal];
    if (field) {
      form.setError(field, { message });
      focusAfterSave.current = () => form.setFocus(field);
    }
    setStale(error === "product_changed");
    setStatus({ ok: false, text: field ? content.invalid : message });
    return false;
  }

  return (
    <form
      onSubmit={(event) =>
        void form.handleSubmit(submit, () => setStatus({ ok: false, text: content.invalid }))(event)
      }
      noValidate
      // A focused field scrolls clear of the bar at the top and the one at the bottom.
      className="flex flex-col gap-5 [&_:is(input,select,textarea,button)]:scroll-mt-20 [&_:is(input,select,textarea,button)]:scroll-mb-32"
    >
      <div>
        <BackLink href={adminPaths.products} label={content.back} />
        <PageHeading size="panel">{product ? content.editTitle : content.addTitle}</PageHeading>
      </div>

      {/* Nothing can be typed while the save runs: it would be lost with the answer. */}
      <div
        inert={saving}
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]"
      >
        <div className="flex min-w-0 flex-col gap-4">
          <BasicsSection form={form} published={published} />
          <PhotosSection form={form} uploading={uploading} onUploading={setUploading} />
          <SpecificationSection form={form} />
          <FaqFields form={form} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <PublicationSection form={form} categories={categories} published={published} />
          <PriceSection form={form} product={product} />
          <ShippingSection form={form} />
          <SeoSection form={form} />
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
        </div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-border bg-admin-bg px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mr-auto w-full min-w-0 empty:hidden sm:w-auto">
          {status && !(status.ok && isDirty) ? (
            <StatusLine status={status} />
          ) : (
            isDirty && <p className="text-muted">{content.unsaved}</p>
          )}
          {stale && (
            <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
              {content.reload}
            </Button>
          )}
        </div>
        {product?.shopPath && (
          <NewTabLink href={product.shopPath} label={content.preview} hint={content.previewHint} />
        )}
        <Button type="submit" disabled={saving || uploading || deletion.pending}>
          {saving
            ? content.saving
            : uploading
              ? content.uploading
              : product
                ? content.save
                : content.add}
        </Button>
      </div>
    </form>
  );
}
