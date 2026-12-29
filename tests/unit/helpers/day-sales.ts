import type { DaySales } from "@/lib/types/admin-reports";

// A day of the sales report without a sale.
export const daySales = (day: string): DaySales => ({
  day,
  orders: 0,
  itemsGross: 0,
  codeDiscountGross: 0,
  bundleDiscountGross: 0,
  shippingGross: 0,
  soldGross: 0,
  refundedItemsGross: 0,
  refundedShippingGross: 0,
});
