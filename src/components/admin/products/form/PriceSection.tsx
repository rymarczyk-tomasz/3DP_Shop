import { useWatch } from "react-hook-form";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Select } from "@/components/ui/Select";
import { productFormContent } from "@/content/pl/product-form";
import { fieldProps } from "@/lib/form-field";
import { formatPLN } from "@/lib/money";
import { previewLowestPrice, toSaleDates } from "@/lib/pricing/sale-plan";
import { salesOfProduct } from "@/lib/pricing/scheduled-sales";
import type { ScheduledSale } from "@/lib/types/pricing";
import type { AdminProductFormData } from "@/lib/types/product-form";
import { salePreviewSchema, vatRates } from "@/lib/validation/product-form";
import type { FormSectionProps } from "./product-form-type";

const { price: content } = productFormContent;

type PriceSectionProps = FormSectionProps & { product: AdminProductFormData | null };

export function PriceSection({ form, product }: PriceSectionProps) {
  const [price, sale, categoryId] = useWatch({
    control: form.control,
    name: ["price", "sale", "categoryId"],
  });
  const scheduled = product
    ? salesOfProduct(product.scheduledSales, { productId: product.id, categoryId })
    : [];
  return (
    <SectionCard title={content.title}>
      <div className="grid grid-cols-2 gap-4">
        <Input
          label={content.gross}
          inputMode="decimal"
          autoComplete="off"
          {...fieldProps(form, "price")}
        />
        <Select label={content.vat} {...fieldProps(form, "vatRate")}>
          {vatRates.map((rate) => (
            <option key={rate} value={rate}>
              {content.vatRate(rate)}
            </option>
          ))}
        </Select>
      </div>
      <SwitchField form={form} name="sale.enabled" label={content.sale} />
      {sale.enabled && (
        <>
          <Input
            label={content.saleGross}
            inputMode="decimal"
            autoComplete="off"
            {...fieldProps(form, "sale.price")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={content.from} type="date" {...fieldProps(form, "sale.from")} />
            <Input label={content.to} type="date" {...fieldProps(form, "sale.to")} />
          </div>
          <p className="text-sm text-muted">{content.daysHint}</p>
          <LowestPrice price={price} sale={sale} product={product} scheduled={scheduled} />
        </>
      )}
      {scheduled.length > 0 && (
        <p className="text-sm text-muted">
          {content.scheduled(scheduled.map(({ name, percent }) => `${name} (−${percent}%)`))}
        </p>
      )}
    </SectionCard>
  );
}

type LowestPriceProps = {
  price: string;
  sale: { enabled: boolean; price: string; from: string; to: string };
  product: AdminProductFormData | null;
  scheduled: readonly ScheduledSale[];
};

// What Omnibus will make the shop show, before anything is saved.
function LowestPrice({ price, sale, product, scheduled }: LowestPriceProps) {
  if (!product?.published) return <p className="text-sm text-muted">{content.neverSold}</p>;

  const parsed = salePreviewSchema.safeParse({ price, sale });
  if (!parsed.success || !parsed.data.sale) return null;
  const lowest = previewLowestPrice(
    product.priceRanges,
    {
      priceGross: parsed.data.price,
      salePriceGross: parsed.data.sale.priceGross,
      ...toSaleDates(parsed.data.sale, product),
    },
    product.readAt,
    scheduled,
  );
  return (
    <p role="status" className="text-sm text-muted">
      {lowest !== null && content.lowest(formatPLN(lowest))}
    </p>
  );
}
