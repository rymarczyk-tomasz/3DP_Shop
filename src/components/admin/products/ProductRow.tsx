import { ArrowLeftRight } from "lucide-react";
import {
  CardActions,
  CardCell,
  CardHeading,
  CardRow,
  CardSwitch,
} from "@/components/admin/CardTable";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { adminProductsContent, productStatusLabels } from "@/content/pl/admin-products";
import { productEditPath } from "@/lib/admin/product-paths";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import type { AdminProductRow } from "@/lib/types/admin-products";

const { list } = adminProductsContent;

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
    <CardRow>
      <CardHeading name={name} image={product.image && { ...product.image, alt: "" }}>
        {product.sku}
        {product.status === "DRAFT" && !deleted && (
          <Badge tone="info" className="ml-2">
            {productStatusLabels.DRAFT}
          </Badge>
        )}
      </CardHeading>
      <CardCell className="text-muted">{product.categoryName}</CardCell>
      <CardCell className="text-right font-bold whitespace-nowrap xl:text-left">
        {formatPLN(product.priceGross)}
        {regularPriceGross !== null && (
          <span className="block text-[13px] font-normal text-accent-text">
            {list.sale(salePercent(product.priceGross, regularPriceGross))}
          </span>
        )}
      </CardCell>
      <CardCell className="col-span-2">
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
      </CardCell>
      <CardCell className={cn(deleted && "hidden xl:table-cell")}>
        {!deleted && (
          <CardSwitch
            column={list.paused}
            label={list.pausedProduct(name)}
            checked={product.salesPaused}
            onChange={onPause}
          />
        )}
      </CardCell>
      <CardCell className={cn(deleted && "hidden xl:table-cell")}>
        {!deleted && (
          <CardSwitch
            column={list.visible}
            label={list.visibleProduct(name)}
            checked={product.status === "ACTIVE"}
            onChange={onVisibility}
          />
        )}
      </CardCell>
      <CardActions>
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
      </CardActions>
    </CardRow>
  );
}
