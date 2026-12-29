// Polish calendar days, "2026-11-01", both included.
export type ReportPeriod = { from: string; to: string };

export type ReportKind = "sales" | "products" | "codes";

// What counts as a sale and on which day: src/lib/admin/sales.ts.
export type SalesFigures = {
  orders: number;
  // The products at the prices of the order, before the discounts below.
  itemsGross: number;
  codeDiscountGross: number;
  bundleDiscountGross: number;
  shippingGross: number;
  // The three above taken together: what the orders cost.
  soldGross: number;
  refundedItemsGross: number;
  refundedShippingGross: number;
};

export type DaySales = SalesFigures & { day: string };

export type ProductSales = {
  // The product of the order, or the SKU when the order does not know the product.
  key: string;
  // As in the newest order of the report.
  name: string;
  sku: string;
  soldUnits: number;
  refundedUnits: number;
  // After discounts, without the delivery.
  soldGross: number;
  refundedGross: number;
};

export type CodeSales = {
  // Null: the orders without a code, so the report adds up to all the sales.
  code: string | null;
  freeShipping: boolean;
  orders: number;
  discountGross: number;
  soldGross: number;
  refundedGross: number;
};
