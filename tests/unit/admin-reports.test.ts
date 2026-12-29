import { describe, expect, it } from "vitest";
import { parseReportPeriod, periodPresets, reportsHref } from "@/lib/admin/report-paths";
import { chartStepOf, salesBySteps } from "@/lib/admin/sales-figures";
import { csvAmount, csvFile, csvLine } from "@/lib/csv";
import { reportPeriodSchema } from "@/lib/validation/admin-reports";
import { addDays, dayKeysBetween, lastDays } from "@/lib/warsaw-day";
import { daySales } from "./helpers/day-sales";

describe("report period", () => {
  // 00:30 on 1 March 2024 in Warsaw, still February in UTC.
  const now = new Date("2024-02-29T23:30:00Z");

  it("offers Polish calendar periods that end today or with the last month", () => {
    expect(periodPresets(now)).toEqual({
      week: { from: "2024-02-24", to: "2024-03-01" },
      days30: { from: "2024-02-01", to: "2024-03-01" },
      month: { from: "2024-03-01", to: "2024-03-01" },
      previousMonth: { from: "2024-02-01", to: "2024-02-29" },
      year: { from: "2024-01-01", to: "2024-03-01" },
    });
    expect(periodPresets(new Date("2026-01-15T12:00:00Z")).previousMonth).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
  });

  it("reads back the address it writes", () => {
    const period = { from: "2023-11-01", to: "2023-11-30" };
    expect(reportsHref(period)).toBe("/admin/raporty?od=2023-11-01&do=2023-11-30");
    const { searchParams } = new URL(reportsHref(period), "https://shop.test");
    expect(parseReportPeriod(Object.fromEntries(searchParams), now)).toEqual({
      period,
      refused: false,
    });
  });

  it("falls back to 30 days and says so when the address made no sense", () => {
    const period = periodPresets(now).days30;
    expect(parseReportPeriod({}, now)).toEqual({ period, refused: false });
    const tomorrow = addDays(lastDays(new Date(), 1).to, 1);
    for (const [od, end] of [
      ["2023-11-30", "2023-11-01"],
      ["2023-02-30", "2023-03-01"],
      ["2023-11-01", undefined],
      ["2023-11-01", "x"],
      ["1999-12-31", "2000-01-02"],
      ["2021-01-01", "2024-01-01"],
      [tomorrow, tomorrow],
    ]) {
      expect(parseReportPeriod({ od, do: end }, now), `${od} ${end}`).toEqual({
        period,
        refused: true,
      });
    }
  });
});

describe("the longest report", () => {
  it("is three years, also from 29 February", () => {
    const accepts = (from: string, to: string) =>
      reportPeriodSchema.safeParse({ from, to }).success;
    expect(accepts("2021-01-01", "2023-12-31")).toBe(true);
    expect(accepts("2021-01-01", "2024-01-01")).toBe(false);
    expect(accepts("2020-02-29", "2023-02-28")).toBe(true);
    expect(accepts("2020-02-29", "2023-03-01")).toBe(false);
  });
});

describe("report chart", () => {
  it("shows days, weeks or months, never more bars than a phone fits", () => {
    const threeYears = 3 * 365 + 1;
    const stepOf = (days: number) =>
      chartStepOf({ from: "2022-01-01", to: addDays("2022-01-01", days - 1) });
    expect([1, 31, 32, 182, 183, threeYears].map(stepOf)).toEqual([
      "day",
      "day",
      "week",
      "week",
      "month",
      "month",
    ]);
    const bars = (days: number) =>
      salesBySteps(
        dayKeysBetween("2022-01-31", addDays("2022-01-31", days - 1)).map(daySales),
        stepOf(days),
      ).length;
    expect(bars(182)).toBeLessThanOrEqual(27);
    expect(bars(threeYears)).toBeLessThanOrEqual(37);
  });

  it("adds up the days of a week from Monday and keeps to the period", () => {
    const days = dayKeysBetween("2026-10-23", "2026-11-03").map((day) => ({
      ...daySales(day),
      soldGross: 100,
      refundedItemsGross: day === "2026-10-23" ? 250 : 0,
      refundedShippingGross: day === "2026-10-26" ? 10 : 0,
    }));
    expect(salesBySteps(days, "week")).toEqual([
      { from: "2026-10-23", to: "2026-10-25", gross: 50 },
      { from: "2026-10-26", to: "2026-11-01", gross: 690 },
      { from: "2026-11-02", to: "2026-11-03", gross: 200 },
    ]);
    expect(salesBySteps(days, "month")).toEqual([
      { from: "2026-10-23", to: "2026-10-31", gross: 640 },
      { from: "2026-11-01", to: "2026-11-03", gross: 300 },
    ]);
  });
});

describe("csvFile", () => {
  it("starts with a byte order mark and ends every line", () => {
    expect(csvFile(["Dzień", "Sprzedaż (zł)"], [csvLine(["2026-11-01", csvAmount(-1205)])])).toBe(
      "\uFEFFDzień;Sprzedaż (zł)\r\n2026-11-01;-12,05\r\n",
    );
  });
});
