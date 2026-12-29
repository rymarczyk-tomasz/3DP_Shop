import { invoiceContent as content } from "@/content/pl/invoices";
import { InvoiceKind, type PaymentMethod } from "@/generated/prisma/enums";
import type {
  CorrectionDocument,
  CorrectionLine,
  InvoiceBuyer,
  InvoiceLine,
  VatInvoiceDocument,
} from "@/lib/invoices/types";
import { sumGrosze } from "@/lib/money";
import { readRefundLines } from "@/lib/orders/refund-state";
import { warsawDayKey } from "@/lib/warsaw-day";

// Builds the documents from the snapshot of the order. Every line carries what the customer paid
// for it, so the lines add up to the payment to the grosz and nothing is divided into unit prices.

export type InvoiceOrder = {
  id: string;
  number: number;
  shippingName: string;
  shippingGross: number;
  shippingVatRate: number;
  totalGross: number;
  items: { id: string; name: string; quantity: number; vatRate: number; lineTotalGross: number }[];
};

export type CorrectedRefund = {
  id: string;
  items: unknown;
  shippingGross: number;
  amountGross: number;
};

type Dates = { now: Date; soldAt: Date; paidAt: Date };
type Common = { buyer: InvoiceBuyer; paymentMethod: PaymentMethod; dates: Dates };

// The order and its refunds do not add up, so a person has to decide.
export class InvoiceAmountsError extends Error {
  constructor() {
    super("The amounts of the order do not add up");
    this.name = "InvoiceAmountsError";
  }
}

// KSeF takes at most 256 characters.
const lineName = (name: string) => name.slice(0, 256);

const tail = (id: string) => id.slice(-8);

// Printed on the invoice as the order number. The end of the id tells two databases that use one
// account apart.
export function invoiceReference(
  order: Pick<InvoiceOrder, "id" | "number">,
  refundId: string | null,
): string {
  const own = `${order.number}-${tail(order.id)}`;
  return refundId ? `${own}-K-${tail(refundId)}` : own;
}

const days = ({ now, soldAt, paidAt }: Dates) => ({
  issueDay: warsawDayKey(now),
  saleDay: warsawDayKey(soldAt),
  paidDay: warsawDayKey(paidAt),
});

type PricedLine = InvoiceLine & { key: string };

const shippingKey = "shipping";

function pricedLines(order: InvoiceOrder): PricedLine[] {
  const lines = order.items.map(({ id, name, quantity, vatRate, lineTotalGross }) => ({
    key: id,
    name: lineName(name),
    quantity,
    vatRate,
    totalGross: lineTotalGross,
  }));
  // Free delivery is no line at all.
  if (order.shippingGross > 0) {
    lines.push({
      key: shippingKey,
      name: lineName(content.shippingLine(order.shippingName)),
      quantity: 1,
      vatRate: order.shippingVatRate,
      totalGross: order.shippingGross,
    });
  }
  return lines;
}

export function buildVatInvoice(
  order: InvoiceOrder,
  { buyer, paymentMethod, dates }: Common,
): VatInvoiceDocument {
  const lines = pricedLines(order).map(({ name, quantity, vatRate, totalGross }) => ({
    name,
    quantity,
    vatRate,
    totalGross,
  }));
  if (sumGrosze(lines.map(({ totalGross }) => totalGross)) !== order.totalGross) {
    throw new InvoiceAmountsError();
  }
  return {
    kind: InvoiceKind.INVOICE,
    reference: invoiceReference(order, null),
    buyer,
    paymentMethod,
    ...days(dates),
    lines,
    totalGross: order.totalGross,
  };
}

// What the refunds took back, per line.
function takenBack(refunds: readonly CorrectedRefund[]) {
  const taken = new Map<string, { quantity: number; totalGross: number }>();
  const take = (key: string, quantity: number, totalGross: number) => {
    const sofar = taken.get(key) ?? { quantity: 0, totalGross: 0 };
    taken.set(key, {
      quantity: sofar.quantity + quantity,
      totalGross: sofar.totalGross + totalGross,
    });
  };
  for (const { items, shippingGross } of refunds) {
    for (const line of readRefundLines(items)) {
      take(line.orderItemId, line.quantity, line.amountGross);
    }
    if (shippingGross > 0) take(shippingKey, 1, shippingGross);
  }
  return (key: string) => taken.get(key) ?? { quantity: 0, totalGross: 0 };
}

// Only the lines this refund changes. "Before" is the state after the corrections already issued.
export function buildCorrection(
  order: InvoiceOrder,
  {
    refund,
    earlier,
    correctedExternalId,
    buyer,
    paymentMethod,
    dates,
  }: Common & {
    refund: CorrectedRefund;
    earlier: readonly CorrectedRefund[];
    correctedExternalId: string;
  },
): CorrectionDocument {
  const previous = takenBack(earlier);
  const now = takenBack([refund]);
  const lines = pricedLines(order).flatMap(
    ({ key, name, vatRate, quantity, totalGross }): CorrectionLine[] => {
      const own = now(key);
      if (own.quantity === 0) return [];
      const past = previous(key);
      const before = {
        quantity: quantity - past.quantity,
        totalGross: totalGross - past.totalGross,
      };
      const after = {
        quantity: before.quantity - own.quantity,
        totalGross: before.totalGross - own.totalGross,
      };
      return [{ name, vatRate, before, after }];
    },
  );
  const difference = sumGrosze(
    lines.map(({ before, after }) => before.totalGross - after.totalGross),
  );
  // Two refunds of the same pieces can both go out (settleRefund()); no invoice shows that.
  const belowZero = lines.some(({ after }) => after.quantity < 0 || after.totalGross < 0);
  if (belowZero || difference !== refund.amountGross) throw new InvoiceAmountsError();
  return {
    kind: InvoiceKind.CORRECTION,
    reference: invoiceReference(order, refund.id),
    correctedExternalId,
    buyer,
    paymentMethod,
    ...days(dates),
    lines,
    totalGross: -refund.amountGross,
  };
}
