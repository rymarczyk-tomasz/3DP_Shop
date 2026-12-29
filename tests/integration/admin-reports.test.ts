import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

import { POST as exportPost } from "@/app/api/admin/reports/export/route";
import type { Prisma } from "@/generated/prisma/client";
import { DiscountType, OrderStatus, PaymentStatus } from "@/generated/prisma/enums";
import * as audit from "@/lib/admin/audit";
import { getDashboard } from "@/lib/admin/dashboard";
import { getSalesReports, salesByCode, salesByDay, salesByProduct } from "@/lib/admin/sales";
import {
  netSalesOf,
  refundedGrossOf,
  totalOfCodes,
  totalOfProducts,
  totalSales,
} from "@/lib/admin/sales-figures";
import * as passwordCheck from "@/lib/auth/password-check";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { anonymizeOrder } from "@/lib/orders/anonymize";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { readOrderDiscounts } from "@/lib/orders/order-discounts";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

// The reports count every order of the shop, so these are in months of 2003 and 2004 no other test uses.
// Every test has a month of its own.

const domain = "admin-reports.example.com";
const emailHmac = "admin-reports-test";
const ip = "203.0.113.79";
const codes = { percent: "RAPORT10", shipping: "RAPORTDOSTAWA" };
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let customer: { cookie: string };
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  await removeOrders(emailHmac);
  await db.discountCode.deleteMany({ where: { code: { in: Object.values(codes) } } });
  await db.auditLog.deleteMany({ where: { entityType: "Report" } });
  await removeUsers(`@${domain}`);
}

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  customer = await signedInCustomer();
  await db.discountCode.createMany({
    data: [
      { code: codes.percent, type: DiscountType.PERCENT, value: 10 },
      { code: codes.shipping, type: DiscountType.FREE_SHIPPING, value: 0 },
    ],
  });
});
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
});

// 165,00 zł: three holders for 100,00, a stand for 50,00 and the delivery for 15,00, after a
// discount of 50,00.
const order = (paidAt: string | null, data: Partial<Prisma.OrderUncheckedCreateInput> = {}) =>
  createPaidOrder({ emailHmac, domain }, { paidAt: paidAt && new Date(paidAt), ...data });

type PaidOrder = Awaited<ReturnType<typeof createPaidOrder>>;

const refund = (
  { id, payments }: PaidOrder,
  data: Pick<Prisma.RefundUncheckedCreateInput, "amountGross"> &
    Partial<Prisma.RefundUncheckedCreateInput>,
) =>
  db.refund.create({
    data: {
      orderId: id,
      paymentId: payments[0]!.id,
      items: [],
      status: PaymentStatus.SUCCEEDED,
      ...data,
    },
  });

const month = (value: string, lastDay: number) => ({
  from: `${value}-01`,
  to: `${value}-${lastDay}`,
});

describe("sales reports", () => {
  it("add up to the same sales, with partial refunds, bundles, codes and removed data", async () => {
    const period = month("2003-01", 31);
    const withCode = await order("2003-01-05T12:00:00Z", {
      discountCode: codes.percent,
      // 30,00 of the 50,00 zł comes from two bundles, the rest from the code.
      promotionDiscounts: [
        { id: "a", name: "Zestaw A", amountGross: 2000 },
        { id: "b", name: "Zestaw B", amountGross: 1000 },
      ],
      status: OrderStatus.DELIVERED,
    });
    await order("2003-01-06T12:00:00Z", {
      promotionDiscounts: [{ id: "a", name: "Zestaw A", amountGross: 5000 }],
    });
    const freeShipping = await order("2003-01-07T12:00:00Z", {
      discountCode: codes.shipping,
      discountGross: 0,
      itemsGross: 15_000,
      shippingGross: 0,
      totalGross: 15_000,
    });
    // One holder with the delivery, then everything of the other order.
    await refund(withCode, {
      amountGross: 4833,
      shippingGross: 1500,
      items: [{ orderItemId: `${withCode.id}-holder`, quantity: 1, amountGross: 3333 }],
      settledAt: new Date("2003-01-10T12:00:00Z"),
    });
    await refund(freeShipping, {
      amountGross: 15_000,
      items: [
        { orderItemId: `${freeShipping.id}-holder`, quantity: 3, amountGross: 10_000 },
        { orderItemId: `${freeShipping.id}-stand`, quantity: 1, amountGross: 5000 },
      ],
      settledAt: new Date("2003-01-11T12:00:00Z"),
    });
    await db.order.update({
      where: { id: freeShipping.id },
      data: { status: OrderStatus.REFUNDED },
    });
    await db.$transaction((tx) => anonymizeOrder(tx, withCode, new Date()));

    const reports = await getSalesReports(period);
    const sales = totalSales(reports.days);

    expect(sales).toEqual({
      orders: 3,
      itemsGross: 55_000,
      codeDiscountGross: 2000,
      bundleDiscountGross: 8000,
      shippingGross: 3000,
      soldGross: 48_000,
      refundedItemsGross: 18_333,
      refundedShippingGross: 1500,
    });
    expect(reports.products).toEqual([
      {
        key: "REFUND-holder",
        name: "holder",
        sku: "REFUND-holder",
        soldUnits: 9,
        refundedUnits: 4,
        soldGross: 30_000,
        refundedGross: 13_333,
      },
      {
        key: "REFUND-stand",
        name: "stand",
        sku: "REFUND-stand",
        soldUnits: 3,
        refundedUnits: 1,
        soldGross: 15_000,
        refundedGross: 5000,
      },
    ]);
    const row = { freeShipping: false, orders: 1, discountGross: 0, refundedGross: 0 };
    expect(reports.codes).toEqual([
      { ...row, code: codes.percent, discountGross: 2000, soldGross: 16_500, refundedGross: 4833 },
      {
        ...row,
        code: codes.shipping,
        freeShipping: true,
        soldGross: 15_000,
        refundedGross: 15_000,
      },
      { ...row, code: null, soldGross: 16_500 },
    ]);

    // What the page explains: the products and the delivery are the sales, and so are the codes.
    expect(sales.itemsGross - 10_000 + sales.shippingGross).toBe(sales.soldGross);
    const products = totalOfProducts(reports.products);
    expect(products.soldGross + sales.shippingGross).toBe(sales.soldGross);
    expect(products.refundedGross + sales.refundedShippingGross).toBe(refundedGrossOf(sales));
    expect(totalOfCodes(reports.codes)).toEqual({
      orders: sales.orders,
      discountGross: sales.codeDiscountGross,
      soldGross: sales.soldGross,
      refundedGross: refundedGrossOf(sales),
    });
  });

  it("take a refund off on the day the money went out, not in the month of the order", async () => {
    const paid = await order("2003-02-20T12:00:00Z", { discountCode: codes.percent });
    await refund(paid, {
      amountGross: 5000,
      items: [{ orderItemId: `${paid.id}-stand`, quantity: 1, amountGross: 5000 }],
      createdAt: new Date("2003-02-21T12:00:00Z"),
      settledAt: new Date("2003-03-02T12:00:00Z"),
    });

    const february = await getSalesReports(month("2003-02", 28));
    expect(netSalesOf(totalSales(february.days))).toBe(16_500);

    const march = await getSalesReports(month("2003-03", 31));
    expect(march.days[1]).toMatchObject({ day: "2003-03-02", orders: 0, refundedItemsGross: 5000 });
    expect(netSalesOf(totalSales(march.days))).toBe(-5000);
    expect(march.products).toEqual([
      expect.objectContaining({ key: "REFUND-stand", soldUnits: 0, refundedUnits: 1 }),
    ]);
    expect(march.codes).toEqual([
      expect.objectContaining({ code: codes.percent, orders: 0, refundedGross: 5000 }),
    ]);
  });

  it("leave out unpaid orders, refunds that did not go out and second payments", async () => {
    const period = month("2003-04", 30);
    const paid = await order("2003-04-10T12:00:00Z");
    const unpaid = { createdAt: new Date("2003-04-11T12:00:00Z"), discountCode: codes.percent };
    await order(null, { ...unpaid, status: OrderStatus.AWAITING_PAYMENT });
    await order(null, { ...unpaid, status: OrderStatus.CANCELLED });
    const settledAt = new Date("2003-04-12T12:00:00Z");
    await refund(paid, { amountGross: 1000, status: PaymentStatus.PENDING });
    await refund(paid, { amountGross: 1000, status: PaymentStatus.FAILED, settledAt });
    await refund(paid, { amountGross: 16_500, overpayment: true, settledAt });

    const { days, products, codes: byCode } = await getSalesReports(period);
    expect(totalSales(days)).toMatchObject({ orders: 1, soldGross: 16_500 });
    expect(refundedGrossOf(totalSales(days))).toBe(0);
    expect(totalOfProducts(products)).toMatchObject({ soldUnits: 4, refundedGross: 0 });
    expect(byCode.map(({ code }) => code)).toEqual([null]);
  });

  it("count a late payment of a cancelled order on the day it came", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const late = await order(null, {
      status: OrderStatus.CANCELLED,
      createdAt: new Date("2003-05-02T12:00:00Z"),
      payments: {
        create: {
          method: "ONLINE",
          provider: "mock",
          externalId: "mock_reports_late",
          amountGross: 16_500,
          status: PaymentStatus.FAILED,
        },
      },
    });
    await expect(
      markOrderPaid({
        payment: { paymentId: late.payments[0]!.id },
        amountGross: 16_500,
        currency: "PLN",
        actorLabel: "webhook:mock",
        now: new Date("2003-05-20T12:00:00Z"),
      }),
    ).resolves.toBe("late_payment_restored");

    const days = await salesByDay(month("2003-05", 31));
    expect(days.filter(({ orders }) => orders > 0)).toEqual([
      expect.objectContaining({ day: "2003-05-20", orders: 1, soldGross: 16_500 }),
    ]);
  });

  it("use Polish days around a clock change, whatever the time zone of the database", async () => {
    // Clocks went back on 26.10.2003, so that day lasted from 22:00 UTC on 25.10 for 25 hours.
    for (const paidAt of [
      "2003-10-25T21:59:59.999Z",
      "2003-10-25T22:00:00Z",
      "2003-10-26T22:59:59.999Z",
      "2003-10-26T23:00:00Z",
    ]) {
      await order(paidAt);
    }
    const ordersOf = (days: Awaited<ReturnType<typeof salesByDay>>) =>
      days.map(({ day, orders }) => [day, orders]);

    const period = { from: "2003-10-25", to: "2003-10-27" };
    const expected = [
      ["2003-10-25", 1],
      ["2003-10-26", 2],
      ["2003-10-27", 1],
    ];
    expect(ordersOf(await salesByDay(period))).toEqual(expected);
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL TIME ZONE 'America/New_York'`;
      expect(ordersOf(await salesByDay(period, tx))).toEqual(expected);
    });
    expect(ordersOf(await salesByDay({ from: "2003-10-26", to: "2003-10-26" }))).toEqual([
      ["2003-10-26", 2],
    ]);
  });

  it("keep a renamed product in one row, under its newest name", async () => {
    const item = (id: string, name: string, sku: string, productId = "reports-product") => ({
      id,
      productId,
      name,
      sku,
      unitGross: 5000,
      regularUnitGross: 5000,
      vatRate: 23,
      quantity: 1,
      lineTotalGross: 5000,
      dispatchDays: 2,
    });
    await order("2003-06-01T12:00:00Z", {
      items: { create: [item("reports-1", "Stara nazwa", "OLD")] },
    });
    await order("2003-06-02T12:00:00Z", {
      // Another product took over the old SKU.
      items: {
        create: [
          item("reports-2", "Nowa nazwa", "NEW"),
          item("reports-3", "Inny produkt", "OLD", "reports-other"),
        ],
      },
    });
    const products = await salesByProduct(month("2003-06", 30));
    expect(products.map(({ name, sku, soldUnits }) => [name, sku, soldUnits])).toEqual([
      ["Nowa nazwa", "NEW", 2],
      ["Inny produkt", "OLD", 1],
    ]);
  });

  it("sum beyond a 32-bit integer", async () => {
    const huge = { itemsGross: 2_000_000_000, discountGross: 0, totalGross: 2_000_001_500 };
    await order("2003-07-01T12:00:00Z", huge);
    await order("2003-07-01T12:00:00Z", huge);
    const period = month("2003-07", 31);
    expect(totalSales(await salesByDay(period)).soldGross).toBe(4_000_003_000);
    expect((await salesByCode(period))[0]?.soldGross).toBe(4_000_003_000);
  });

  it("ignore a bundle snapshot the order page ignores too", async () => {
    const bundle = { id: "a", name: "Zestaw", amountGross: 1000 };
    const snapshots: Prisma.InputJsonValue[] = [
      [{ ...bundle, amountGross: 9000 }],
      [bundle, { ...bundle, amountGross: "1000" }],
      [bundle, { ...bundle, amountGross: -500 }],
      [bundle, { ...bundle, amountGross: 0.5 }],
      [bundle, { ...bundle, amountGross: 9_000_000_000 }],
      [bundle, { amountGross: 1000 }],
      [bundle, "Zestaw"],
      [],
      bundle,
    ];
    for (const promotionDiscounts of snapshots) {
      const { discountGross, discountCode } = await order("2003-08-01T12:00:00Z", {
        discountCode: codes.percent,
        promotionDiscounts,
      });
      expect(readOrderDiscounts({ discountGross, discountCode, promotionDiscounts })).toHaveLength(
        1,
      );
    }
    expect(totalSales(await salesByDay(month("2003-08", 31)))).toMatchObject({
      codeDiscountGross: snapshots.length * 5000,
      bundleDiscountGross: 0,
    });
  });

  it("agree with the dashboard, whose window starts at Polish midnight", async () => {
    // 30 days back from 12.11 open at 22:00 UTC on 13.10, still in summer time.
    await order("2004-11-12T09:00:00Z");
    await order("2004-10-13T22:30:00Z");
    await order("2004-10-13T21:30:00Z");
    const { sales } = await getDashboard(new Date("2004-11-12T10:00:00Z"));
    const reported = totalSales(await salesByDay({ from: "2004-10-14", to: "2004-11-12" }));
    expect(sales.currentGross).toBe(netSalesOf(reported));
    expect(sales.orderCount).toBe(reported.orders);
    expect(sales).toMatchObject({ orderCount: 2, previousGross: 16_500 });
  });
});

describe("POST /api/admin/reports/export", () => {
  const post = (
    body: unknown,
    { cookie = admin.cookie, site = "same-origin" }: { cookie?: string; site?: string } = {},
  ) => {
    const headers = new Headers(requestHeaders({ ip, cookie }));
    headers.set("sec-fetch-site", site);
    return exportPost(
      new Request("http://localhost:3000/api/admin/reports/export", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      }),
    );
  };
  const exports = () => db.auditLog.findMany({ where: { actorId: admin.userId } });
  const period = month("2003-09", 30);

  it("downloads each report without personal data or formulas and records it", async () => {
    const name = '=HYPERLINK("http://evil.test")';
    const sold = await order("2003-09-30T21:30:00Z", {
      discountCode: "-KOD",
      items: {
        create: {
          name,
          sku: "+SKU",
          unitGross: 20_000,
          regularUnitGross: 20_000,
          vatRate: 23,
          quantity: 1,
          lineTotalGross: 15_000,
          dispatchDays: 2,
        },
      },
    });
    const before = (await exports()).length;

    const files: Record<string, string[]> = {};
    for (const report of ["sales", "products", "codes"]) {
      const response = await post({ report, ...period });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
      expect(response.headers.get("content-disposition")).toMatch(
        /^attachment; filename="raport-[a-z-]+-2003-09-01_2003-09-30\.csv"$/,
      );
      const text = await response.text();
      for (const personal of [sold.email, sold.customerName, sold.phone, sold.emailHmac]) {
        expect(text).not.toContain(personal);
      }
      files[report] = text.trimEnd().split("\r\n").slice(1);
    }

    expect(files.sales).toHaveLength(30);
    expect(files.sales!.at(-1)).toBe(
      "2003-09-30;1;200,00;50,00;0,00;15,00;165,00;0,00;0,00;165,00",
    );
    expect(files.products).toEqual([
      `"'=HYPERLINK(""http://evil.test"")";'+SKU;1;0;150,00;0,00;150,00`,
    ]);
    expect(files.codes).toEqual(["'-KOD;1;50,00;165,00;0,00;165,00"]);

    const rows = await exports();
    expect(rows).toHaveLength(before + 3);
    expect(rows.find(({ entityId }) => entityId === "sales")).toMatchObject({
      action: "report.export",
      ip,
      after: { ...period, rows: 30 },
    });
  });

  it("refuses a visitor, a customer, another site and bad input without a trace", async () => {
    const before = (await exports()).length;
    const good = { report: "sales", ...period };
    await expect(post(good, { cookie: "" })).resolves.toMatchObject({ status: 401 });
    await expect(post(good, { cookie: customer.cookie })).resolves.toMatchObject({ status: 401 });
    await expect(post(good, { site: "cross-site" })).resolves.toMatchObject({ status: 403 });
    for (const bad of [
      {},
      { ...good, report: "customers" },
      { ...good, from: "2003-10-01" },
      { ...good, from: "2000-01-01", to: "2010-01-01" },
      { ...good, to: "2003-09-31" },
    ]) {
      await expect(post(bad)).resolves.toMatchObject({ status: 400 });
    }
    expect(await exports()).toHaveLength(before);
  });

  it("gives no file when the audit row cannot be written", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(audit, "recordAudit").mockRejectedValueOnce(new Error("audit failed"));
    await expect(post({ report: "codes", ...period })).resolves.toMatchObject({ status: 500 });
  });

  it("stops at its own rate limit", async () => {
    await db.rateLimit.create({
      data: {
        key: `admin:report-export:user:${hmacSha256(admin.userId)}`,
        count: 20,
        resetAt: new Date(Date.now() + 60_000),
      },
    });
    await expect(post({ report: "sales", ...period })).resolves.toMatchObject({ status: 429 });
  });
});
