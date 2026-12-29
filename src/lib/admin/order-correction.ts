import { db } from "@/lib/db";
import { buyerChangeBlock } from "@/lib/invoices/request";
import {
  correctableValues,
  correctionBlock,
  type CorrectionRefusal,
  correctionSelect,
  correctionVersion,
} from "@/lib/orders/correct-order";
import type { PickupPoint } from "@/lib/shipping/types";

export type OrderCorrectionForm = {
  orderId: string;
  number: number;
  shippingName: string;
  version: string;
  values: ReturnType<typeof correctableValues>;
  point: PickupPoint | null;
  // The company is on an invoice already, or about to be.
  invoiceLocked: boolean;
};

// What /admin/zamowienia/[number]/dane opens with. The caller has already checked the admin.
export async function getOrderCorrection(
  number: number,
): Promise<OrderCorrectionForm | { refusal: CorrectionRefusal } | null> {
  const order = await db.order.findUnique({
    where: { number },
    select: { ...correctionSelect, shippingName: true },
  });
  if (!order) return null;
  const refusal = correctionBlock(order);
  if (refusal) return { refusal };
  return {
    orderId: order.id,
    number,
    shippingName: order.shippingName,
    version: correctionVersion(order),
    values: correctableValues(order),
    point: order.pickupPoint as PickupPoint | null,
    invoiceLocked: order.wantsInvoice && buyerChangeBlock(order.invoices) !== null,
  };
}
