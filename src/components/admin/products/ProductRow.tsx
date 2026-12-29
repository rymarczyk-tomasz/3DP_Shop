import { ArrowLeftRight } from "lucide-react";
import { BodyRow } from "@/components/admin/Table";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { Switch } from "@/components/ui/Switch";
import { adminProductsContent, productStatusLabels } from "@/content/pl/admin-products";
import { productEditPath } from "@/lib/admin/product-paths";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import type { AdminProductRow } from "@/lib/types/admin-products";

const { list } = adminProductsContent;

// A row of the table from xl; below, a card whose cells keep their roles (ProductsTable).
const cellStyles = (className?: string) => cn("xl:px-3 xl:py-2.5", className);

function salePercent(gross: number, regularGross: number): number {
  return Math.round(((regularGross - gross) * 100) / regularGross);
}

type ProductRowProps = {
  product: AdminProductRow;
  onVisibility: (visible: boolean) => void;
  onPause: (paused: boolean) => void;
  onAvailability: () => void;
  onDelete: () => void;
  onRestore: () => void;
};

export function ProductRow({
  product,
  onVisibility,
  onPause,
  onAvailability,
  onDelete,
  onRestore,
}: ProductRowProps) {
  const { name, availability, deleted, regularPriceGross } = product;
  const availabilityText = list.availabilityValue(availability, product.leadTimeDays);
  return (
    <BodyRow
      role="row"
      className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-4 xl:table-row xl:py-0"
    >
      <th
        role="rowheader"
        scope="row"
        className={cellStyles("col-span-2 min-w-0 text-left font-normal")}
      >
        <span className="flex items-center gap-3">
          <span className="relative size-12 shrink-0 overflow-hidden rounded-media bg-surface-2">
            <CoverImage image={product.image && { ...product.image, alt: "" }} sizes="48px" />
          </span>
          <span className="min-w-0 wrap-anywhere">
            <span className="block font-semibold">{name}</span>
            <span className="block text-[13px] text-muted">
              {product.sku}
              {product.status === "DRAFT" && !deleted && (
                <Badge tone="info" className="ml-2">
                  {productStatusLabels.DRAFT}
                </Badge>
              )}
            </span>
          </span>
        </span>
      </th>
      <td role="cell" className={cellStyles("text-muted")}>
        {product.categoryName}
      </td>
      <td role="cell" className={cellStyles("text-right font-bold whitespace-nowrap xl:text-left")}>
        {formatPLN(product.priceGross)}
        {regularPriceGross !== null && (
          <span className="block text-[13px] font-normal text-accent-text">
            {list.sale(salePercent(product.priceGross, regularPriceGross))}
          </span>
        )}
      </td>
      <td role="cell" className={cellStyles("col-span-2")}>
        {deleted ? (
          <span className="text-muted">{availabilityText}</span>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            className="text-left"
            aria-label={list.switchAvailability(
              availabilityText,
              name,
              availability === "READY" ? "MADE_TO_ORDER" : "READY",
            )}
            onClick={onAvailability}
          >
            <ArrowLeftRight aria-hidden className="size-4 shrink-0" />
            {availabilityText}
          </Button>
        )}
      </td>
      <td role="cell" className={cellStyles(cn(deleted && "hidden xl:table-cell"))}>
        {!deleted && (
          <Switch
            checked={product.salesPaused}
            onCheckedChange={onPause}
            aria-label={list.pausedProduct(name)}
            label={<span className="text-[13px] xl:sr-only">{list.paused}</span>}
          />
        )}
      </td>
      <td role="cell" className={cellStyles(cn(deleted && "hidden xl:table-cell"))}>
        {!deleted && (
          <Switch
            checked={product.status === "ACTIVE"}
            onCheckedChange={onVisibility}
            aria-label={list.visibleProduct(name)}
            label={<span className="text-[13px] xl:sr-only">{list.visible}</span>}
          />
        )}
      </td>
      <td role="cell" className={cellStyles("col-span-2 xl:text-right")}>
        <span className="flex flex-wrap gap-2 xl:flex-nowrap xl:justify-end">
          {deleted ? (
            <Button
              variant="secondary"
              size="sm"
              aria-label={list.restoreProduct(name)}
              onClick={onRestore}
            >
              {list.restore}
            </Button>
          ) : (
            <>
              <ButtonLink
                href={productEditPath(product.id)}
                variant="secondary"
                size="sm"
                aria-label={list.editProduct(name)}
              >
                {list.edit}
              </ButtonLink>
              <Button
                variant="danger"
                size="sm"
                aria-label={list.deleteProduct(name)}
                onClick={onDelete}
              >
                {list.delete}
              </Button>
            </>
          )}
        </span>
      </td>
    </BodyRow>
  );
}
