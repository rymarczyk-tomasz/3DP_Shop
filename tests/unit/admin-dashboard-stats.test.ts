import { describe, expect, it } from "vitest";
import {
  dashboardPeriod,
  salesSummary,
  shortCustomerName,
  toPrintRows,
} from "@/lib/admin/dashboard-stats";
import type { SalesFigures } from "@/lib/types/admin-reports";
import { dayKeysBetween, lastDays, warsawDayKey, warsawDayStart } from "@/lib/warsaw-day";
import { daySales } from "./helpers/day-sales";

const at = (iso: string) => new Date(iso);

describe("warsawDayKey", () => {
  it("uses the Polish calendar day, not the UTC one", () => {
    // 23:30 UTC is already the next day in Warsaw, in winter and in summer.
    expect(warsawDayKey(at("2026-11-12T23:30:00Z"))).toBe("2026-11-13");
    expect(warsawDayKey(at("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(warsawDayKey(at("2026-11-12T22:30:00Z"))).toBe("2026-11-12");
  });
});

describe("warsawDayStart", () => {
  it("is Polish midnight, in winter and in summer time", () => {
    expect(warsawDayStart("2026-11-13").toISOString()).toBe("2026-11-12T23:00:00.000Z");
    expect(warsawDayStart("2026-07-01").toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });

  it("is right on the days the clocks change", () => {
    // Back to winter time on 25.10.2026 (a 25-hour day), forward on 29.03.2026 (a 23-hour day).
    expect(warsawDayStart("2026-10-25").toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(warsawDayStart("2026-10-26").toISOString()).toBe("2026-10-25T23:00:00.000Z");
    expect(warsawDayStart("2026-03-29").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(warsawDayStart("2026-03-30").toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });

  it("round-trips through warsawDayKey", () => {
    for (const key of ["2026-03-29", "2026-10-25", "2027-01-01", "2026-06-15"]) {
      const start = warsawDayStart(key);
      expect(warsawDayKey(start)).toBe(key);
      expect(warsawDayKey(new Date(start.getTime() - 1))).not.toBe(key);
    }
  });
});

describe("dashboardPeriod", () => {
  it("covers 60 Polish days, today included, also across a clock change", () => {
    // Clocks went back on 25.10.2026, so these are not 60 × 24 hours.
    expect(dashboardPeriod(at("2026-11-13T10:00:00Z"))).toEqual({
      from: "2026-09-15",
      to: "2026-11-13",
    });
  });

  it("follows the Polish day when it is already tomorrow in UTC terms", () => {
    // 23:30 UTC on 12.11 is 00:30 on 13.11 in Warsaw: the same period as at 10:00 UTC on 13.11.
    expect(dashboardPeriod(at("2026-11-12T23:30:00Z"))).toEqual(
      dashboardPeriod(at("2026-11-13T10:00:00Z")),
    );
  });
});

describe("dayKeysBetween", () => {
  const lastDayKeys = (now: Date, days: number) => {
    const { from, to } = lastDays(now, days);
    return dayKeysBetween(from, to);
  };

  it("lists the days oldest first and ends today", () => {
    expect(lastDayKeys(at("2026-11-13T10:00:00Z"), 3)).toEqual([
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
    ]);
  });

  it("neither doubles nor skips a day around the clock change", () => {
    // Clocks went back on 25.10.2026, so that day lasted 25 hours.
    const days = lastDayKeys(at("2026-10-27T00:30:00Z"), 14);
    expect(days).toHaveLength(14);
    expect(new Set(days).size).toBe(14);
    expect(days.slice(-4)).toEqual(["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]);
  });

  it("crosses a month and a year", () => {
    expect(lastDayKeys(at("2027-01-01T12:00:00Z"), 3)).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
  });
});

describe("salesSummary", () => {
  const period = dashboardPeriod(at("2026-11-13T10:00:00Z"));
  const summaryOf = (sales: Record<string, Partial<SalesFigures>>) =>
    salesSummary(
      dayKeysBetween(period.from, period.to).map((day) => ({ ...daySales(day), ...sales[day] })),
    );

  it("subtracts refunds and compares with the previous 30 days", () => {
    const summary = summaryOf({
      "2026-11-10": { orders: 1, soldGross: 10000 },
      "2026-11-01": { orders: 1, soldGross: 5000 },
      "2026-11-11": { refundedItemsGross: 2000, refundedShippingGross: 1000 },
      "2026-10-01": { orders: 1, soldGross: 10000 },
    });
    expect(summary).toEqual({
      currentGross: 12000,
      previousGross: 10000,
      changePercent: 20,
      orderCount: 2,
      averageBasketGross: 7500,
    });
  });

  it("opens the current window 29 days before today", () => {
    const summary = summaryOf({
      "2026-10-15": { orders: 1, soldGross: 1000 },
      "2026-10-14": { orders: 1, soldGross: 400 },
    });
    expect(summary).toMatchObject({ currentGross: 1000, previousGross: 400, orderCount: 1 });
  });

  it("has no comparison without earlier sales and no basket without orders", () => {
    expect(summaryOf({})).toEqual({
      currentGross: 0,
      previousGross: 0,
      changePercent: null,
      orderCount: 0,
      averageBasketGross: 0,
    });
  });

  it("has no comparison when refunds took all the earlier sales or more", () => {
    for (const refunded of [10000, 12000]) {
      const summary = summaryOf({
        "2026-10-01": { orders: 1, soldGross: 10000, refundedItemsGross: refunded },
      });
      expect(summary).toMatchObject({ previousGross: 10000 - refunded, changePercent: null });
    }
  });

  it("rounds the average basket half-up to a grosz", () => {
    expect(summaryOf({ "2026-11-10": { orders: 2, soldGross: 2001 } })).toMatchObject({
      averageBasketGross: 1001,
    });
  });
});

describe("toPrintRows", () => {
  it("sums units per SKU, most first, with the first name seen", () => {
    const result = toPrintRows([
      { sku: "A", name: "Uchwyt nowy", quantity: 1 },
      { sku: "B", name: "Stojak", quantity: 5 },
      { sku: "A", name: "Uchwyt stary", quantity: 2 },
    ]);
    expect(result).toEqual({
      total: 8,
      rows: [
        { sku: "B", name: "Stojak", quantity: 5 },
        { sku: "A", name: "Uchwyt nowy", quantity: 3 },
      ],
    });
  });

  it("is empty without open orders", () => {
    expect(toPrintRows([])).toEqual({ total: 0, rows: [] });
  });
});

describe("shortCustomerName", () => {
  it("keeps the first name and the initial of the last one", () => {
    expect(shortCustomerName("Marek Wiśniewski")).toBe("Marek W.");
    expect(shortCustomerName("  Anna Maria  żak ")).toBe("Anna Ż.");
    expect(shortCustomerName("Jan")).toBe("Jan");
    expect(shortCustomerName("")).toBe("");
  });
});
