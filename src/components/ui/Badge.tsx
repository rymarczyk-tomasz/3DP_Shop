import type { ComponentProps } from "react";
import { orderStatusLabels, productBadgeLabels } from "@/content/pl/ui";
import { cn } from "@/lib/cn";
import type { OrderStatus, ProductBadgeKind } from "@/lib/types/badges";

const toneClasses = {
  accent: "bg-accent-soft text-accent-soft-text",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-2 text-text",
};

type BadgeTone = keyof typeof toneClasses;

type BadgeProps = ComponentProps<"span"> & { tone?: BadgeTone };

export function Badge({ tone = "accent", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}

const productBadgeTones: Record<ProductBadgeKind, BadgeTone> = {
  BESTSELLER: "accent",
  NEW: "accent",
  SALE: "accent",
  MADE_TO_ORDER: "accent",
  UNAVAILABLE: "neutral",
};

export function ProductBadge({ kind }: { kind: ProductBadgeKind }) {
  return <Badge tone={productBadgeTones[kind]}>{productBadgeLabels[kind]}</Badge>;
}

const orderStatusTones: Record<OrderStatus, BadgeTone> = {
  NEW: "info",
  AWAITING_PAYMENT: "danger",
  PAID: "success",
  IN_PROGRESS: "info",
  SHIPPED: "accent",
  DELIVERED: "neutral",
  CANCELLED: "danger",
  REFUNDED: "neutral",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={orderStatusTones[status]}>{orderStatusLabels[status]}</Badge>;
}
