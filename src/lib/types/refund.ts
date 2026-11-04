// An order item as the refund calculation sees it: the snapshot after the discount split.
export type RefundableItem = {
  id: string;
  quantity: number;
  lineTotalGross: number;
  // What earlier refunds already took back from this item.
  refundedQuantity: number;
  refundedGross: number;
};

export type RefundSelection = { orderItemId: string; quantity: number };

export type RefundLine = { orderItemId: string; quantity: number; amountGross: number };

// Stored in Refund.items, Refund.shippingGross and Refund.amountGross.
export type RefundCalculation = {
  lines: RefundLine[];
  shippingGross: number;
  amountGross: number;
};
