import { describe, expect, it } from "vitest";
import { orderEventLabel } from "@/content/pl/admin-orders";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import {
  orderHref,
  ordersHref,
  parseOrderListFilter,
  parseOrderNumber,
} from "@/lib/admin/order-paths";
import { orderCsvLine, type CsvOrder } from "@/lib/admin/order-csv-line";
import { csvText } from "@/lib/csv";
import { isSameOrigin } from "@/lib/same-origin";

describe("order list address", () => {
  it("reads back every filter it writes", () => {
    for (const status of [undefined, ...Object.values(OrderStatus)]) {
      const url = new URL(ordersHref({ status, page: 3 }), "https://shop.test");
      expect(parseOrderListFilter(Object.fromEntries(url.searchParams))).toEqual({
        status,
        page: 3,
      });
    }
  });

  it("leaves the defaults out and keeps the list position next to an order", () => {
    expect(ordersHref()).toBe("/admin/zamowienia");
    expect(ordersHref({ page: 1 })).toBe("/admin/zamowienia");
    expect(orderHref(1052, { status: "PAID", page: 2 })).toBe(
      "/admin/zamowienia/1052?status=oplacone&strona=2",
    );
  });

  it("falls back to the first page of all orders on nonsense", () => {
    for (const strona of ["0", "-1", "1.5", "abc", "1e9", undefined]) {
      expect(parseOrderListFilter({ status: "constructor", strona })).toEqual({
        status: undefined,
        page: 1,
      });
    }
  });

  it("accepts only whole order numbers the column can hold", () => {
    expect(parseOrderNumber("1052")).toBe(1052);
    for (const value of ["", "0", "01", "-1", "1.5", "1e3", "12a", "2147483648", "99999999999"]) {
      expect(parseOrderNumber(value), value).toBeNull();
    }
  });
});

describe("order export", () => {
  const order: CsvOrder = {
    number: 1052,
    createdAt: new Date("2026-11-02T08:14:00Z"),
    paidAt: new Date("2026-07-01T22:30:00Z"),
    status: OrderStatus.PAID,
    paymentMethod: PaymentMethod.BLIK,
    itemsGross: 123456,
    discountGross: 5,
    discountCode: null,
    shippingGross: 0,
    totalGross: 123451,
    customerName: 'Anna "Ania"; Nowak',
    email: "anna@example.com",
    anonymizedAt: null,
  };

  it("writes Polish time, amounts with a comma and quoted text", () => {
    expect(orderCsvLine(order)).toBe(
      '1052;2026-11-02 09:14;2026-07-02 00:30;Opłacone;BLIK;1234,56;0,05;;0,00;1234,51;"Anna ""Ania""; Nowak";anna@example.com',
    );
  });

  it("leaves out the placeholder address of an order without customer data", () => {
    const line = orderCsvLine({
      ...order,
      customerName: "",
      email: "deleted-1@anonymized.invalid",
      anonymizedAt: new Date(),
    });
    expect(line.endsWith(";;")).toBe(true);
  });

  it("never lets a customer's text run as a formula", () => {
    expect(csvText('=HYPERLINK("http://evil.test")')).toBe(`"'=HYPERLINK(""http://evil.test"")"`);
    for (const start of ["=1", "+1", "-1", "@SUM(A1)", " =1", "\t=1"]) {
      expect(csvText(start).replace(/^"/, "").startsWith("'"), start).toBe(true);
    }
    expect(csvText("Jan Kowalski-Nowak")).toBe("Jan Kowalski-Nowak");
  });
});

describe("order history labels", () => {
  it("names statuses and events in Polish and keeps an unknown type visible", () => {
    expect(orderEventLabel("STATUS_SHIPPED")).toBe("Status: Wysłane");
    expect(orderEventLabel("LATE_PAYMENT")).toContain("Spóźniona");
    expect(orderEventLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
  });
});

describe("isSameOrigin", () => {
  const from = (headers: Record<string, string>) =>
    isSameOrigin(new Request("https://shop.test/api", { headers }));

  it("trusts Sec-Fetch-Site first and compares Origin with the host without it", () => {
    expect(from({ "sec-fetch-site": "same-origin" })).toBe(true);
    expect(from({ "sec-fetch-site": "cross-site" })).toBe(false);
    expect(from({ "sec-fetch-site": "same-site" })).toBe(false);
    expect(from({ origin: "https://shop.test", host: "shop.test" })).toBe(true);
    expect(from({ origin: "https://evil.test", host: "shop.test" })).toBe(false);
    expect(from({ origin: "null", host: "shop.test" })).toBe(false);
    expect(from({ host: "shop.test" })).toBe(false);
  });
});
