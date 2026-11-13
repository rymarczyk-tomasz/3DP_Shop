import { describe, expect, it } from "vitest";
import {
  dailySales,
  lastDayKeys,
  salesSummary,
  shortCustomerName,
  toPrintRows,
  warsawDayKey,
} from "@/lib/admin/dashboard-stats";

const at = (iso: string) => new Date(iso);

describe("warsawDayKey", () => {
  it("uses the Polish calendar day, not the UTC one", () => {
    // 23:30 UTC is already the next day in Warsaw, in winter and in summer.
    expect(warsawDayKey(at("2026-11-12T23:30:00Z"))).toBe("2026-11-13");
    expect(warsawDayKey(at("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
    expect(warsawDayKey(at("2026-11-12T22:30:00Z"))).toBe("2026-11-12");
  });
});

describe("lastDayKeys", () => {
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

describe("dailySales", () => {
  const now = at("2026-11-13T10:00:00Z");

  it("puts every movement on its Polish day and keeps empty days", () => {
    const days = dailySales(
      [
        { at: at("2026-11-12T23:30:00Z"), gross: 5999 },
        { at: at("2026-11-13T08:00:00Z"), gross: 3000 },
        { at: at("2026-11-11T12:00:00Z"), gross: 11500 },
        { at: at("2026-11-11T13:00:00Z"), gross: -4000 },
      ],
      now,
      3,
    );
    expect(days).toEqual([
      { day: "2026-11-11", gross: 7500 },
      { day: "2026-11-12", gross: 0 },
      { day: "2026-11-13", gross: 8999 },
    ]);
  });

  it("ignores movements outside the charted days", () => {
    const days = dailySales([{ at: at("2026-10-01T12:00:00Z"), gross: 5000 }], now);
    expect(days).toHaveLength(14);
    expect(days.every(({ gross }) => gross === 0)).toBe(true);
  });
});

describe("salesSummary", () => {
  const now = at("2026-11-13T10:00:00Z");

  it("subtracts refunds and compares with the previous 30 days", () => {
    const summary = salesSummary(
      [
        { at: at("2026-11-10T10:00:00Z"), gross: 10000 },
        { at: at("2026-11-01T10:00:00Z"), gross: 5000 },
        { at: at("2026-10-01T10:00:00Z"), gross: 10000 },
      ],
      [{ at: at("2026-11-11T10:00:00Z"), gross: 3000 }],
      now,
    );
    expect(summary).toEqual({
      currentGross: 12000,
      previousGross: 10000,
      changePercent: 20,
      orderCount: 2,
      averageBasketGross: 7500,
    });
  });

  it("has no comparison without earlier sales and no basket without orders", () => {
    expect(salesSummary([], [], now)).toEqual({
      currentGross: 0,
      previousGross: 0,
      changePercent: null,
      orderCount: 0,
      averageBasketGross: 0,
    });
  });

  it("rounds the average basket half-up to a grosz", () => {
    const paid = [1001, 1000].map((gross) => ({ at: at("2026-11-10T10:00:00Z"), gross }));
    expect(salesSummary(paid, [], now).averageBasketGross).toBe(1001);
  });

  it("leaves out orders older than both windows and the exact end of the window", () => {
    const summary = salesSummary(
      [
        { at: at("2026-09-01T10:00:00Z"), gross: 9999 },
        { at: now, gross: 9999 },
      ],
      [],
      now,
    );
    expect(summary.currentGross).toBe(0);
    expect(summary.previousGross).toBe(0);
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
