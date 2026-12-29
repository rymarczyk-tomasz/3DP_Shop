import { describe, expect, it } from "vitest";
import { PaymentMethod } from "@/generated/prisma/enums";
import { readInvoiceBuyer, readStoredBuyer } from "@/lib/invoices/buyer";
import {
  buildCorrection,
  buildVatInvoice,
  InvoiceAmountsError,
  invoiceReference,
  type InvoiceOrder,
} from "@/lib/invoices/document";
import { calculateRefund } from "@/lib/orders/refund-amount";

const order: InvoiceOrder = {
  id: "order-id-abcdefgh",
  number: 1042,
  shippingName: "InPost Paczkomat",
  shippingGross: 1500,
  shippingVatRate: 8,
  totalGross: 16_500,
  items: [
    { id: "holder", name: "Uchwyt", quantity: 3, vatRate: 23, lineTotalGross: 10_000 },
    { id: "stand", name: "Stojak", quantity: 1, vatRate: 23, lineTotalGross: 5000 },
  ],
};
const buyer = {
  nip: "1234563218",
  companyName: "Strzelnica Testowa",
  address: { street: "Leśna 1", postalCode: "00-001", city: "Warszawa", country: "PL" as const },
};
const common = {
  buyer,
  paymentMethod: PaymentMethod.BLIK,
  dates: {
    // Already the next day in Poland.
    now: new Date("2026-12-31T23:30:00Z"),
    soldAt: new Date("2026-12-30T23:30:00Z"),
    paidAt: new Date("2026-12-30T12:00:00Z"),
  },
};
const refund = (
  id: string,
  { holder = 0, stand = 0, shippingGross = 0 }: Record<string, number>,
) => {
  const items = [
    ...(holder ? [{ orderItemId: "holder", quantity: 1, amountGross: holder }] : []),
    ...(stand ? [{ orderItemId: "stand", quantity: 1, amountGross: stand }] : []),
  ];
  return { id, items, shippingGross, amountGross: holder + stand + shippingGross };
};

describe("buildVatInvoice", () => {
  it("adds up to the payment, with the delivery at its own rate", () => {
    const invoice = buildVatInvoice(order, common);
    expect(invoice.lines).toEqual([
      { name: "Uchwyt", quantity: 3, vatRate: 23, totalGross: 10_000 },
      { name: "Stojak", quantity: 1, vatRate: 23, totalGross: 5000 },
      { name: "Dostawa: InPost Paczkomat", quantity: 1, vatRate: 8, totalGross: 1500 },
    ]);
    expect(invoice.totalGross).toBe(16_500);
  });

  it("counts the days in Poland", () => {
    expect(buildVatInvoice(order, common)).toMatchObject({
      issueDay: "2027-01-01",
      saleDay: "2026-12-31",
      paidDay: "2026-12-30",
    });
  });

  it("has no line for a free delivery", () => {
    const free = { ...order, shippingGross: 0, totalGross: 15_000 };
    expect(buildVatInvoice(free, common).lines).toHaveLength(2);
  });

  it("refuses an order that does not add up", () => {
    expect(() => buildVatInvoice({ ...order, totalGross: 16_499 }, common)).toThrow(
      InvoiceAmountsError,
    );
  });
});

describe("buildCorrection", () => {
  const build = (own: ReturnType<typeof refund>, earlier: ReturnType<typeof refund>[] = []) =>
    buildCorrection(order, { ...common, refund: own, earlier, correctedExternalId: "77" });

  it("follows partial refunds of one line down to zero, to the grosz", () => {
    const earlier: ReturnType<typeof refund>[] = [];
    let refunded = { refundedQuantity: 0, refundedGross: 0 };
    const states = [1, 2, 3].map((step) => {
      const { lines, amountGross } = calculateRefund({
        items: [{ ...order.items[0]!, ...refunded }],
        selections: [{ orderItemId: "holder", quantity: 1 }],
        shipping: { gross: 0, refundedGross: 0, include: false },
      });
      const own = { id: `r${step}`, items: lines, shippingGross: 0, amountGross };
      const [line] = build(own, earlier).lines;
      earlier.push(own);
      refunded = {
        refundedQuantity: step,
        refundedGross: refunded.refundedGross + amountGross,
      };
      return line!;
    });
    expect(states[0]!.before).toEqual({ quantity: 3, totalGross: 10_000 });
    expect(states[1]!.before).toEqual(states[0]!.after);
    expect(states[2]!.before).toEqual(states[1]!.after);
    expect(states[2]!.after).toEqual({ quantity: 0, totalGross: 0 });
  });

  it("corrects only the delivery when only the delivery went back", () => {
    expect(build(refund("r1", { shippingGross: 1500 })).lines).toEqual([
      {
        name: "Dostawa: InPost Paczkomat",
        vatRate: 8,
        before: { quantity: 1, totalGross: 1500 },
        after: { quantity: 0, totalGross: 0 },
      },
    ]);
  });

  it("refuses a second refund of the same piece and an amount from nowhere", () => {
    const stand = refund("r1", { stand: 5000 });
    expect(() => build({ ...stand, id: "r2" }, [stand])).toThrow(InvoiceAmountsError);
    expect(() => build({ ...stand, amountGross: 5001 })).toThrow(InvoiceAmountsError);
  });
});

describe("invoiceReference", () => {
  it("is the same every time and different for every document", () => {
    expect(invoiceReference(order, null)).toBe("1042-abcdefgh");
    expect(invoiceReference(order, "refund-12345678")).toBe("1042-abcdefgh-K-12345678");
  });
});

describe("the buyer on the order", () => {
  it("needs the whole address for an invoice, but shows a company without one", () => {
    const stored = {
      wantsInvoice: true,
      invoiceData: { ...buyer, address: { ...buyer.address, country: undefined } },
    };
    expect(readInvoiceBuyer(stored)).toEqual(buyer);
    const partial = { ...stored, invoiceData: { ...buyer, address: { city: "Warszawa" } } };
    expect(readInvoiceBuyer(partial)).toBeNull();
    expect(readStoredBuyer(partial)).toMatchObject({ nip: buyer.nip, address: null });
    expect(readStoredBuyer({ ...stored, wantsInvoice: false })).toBeNull();
    expect(readStoredBuyer({ wantsInvoice: true, invoiceData: null })).toBeNull();
  });
});
