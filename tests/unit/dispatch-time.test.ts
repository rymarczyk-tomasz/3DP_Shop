import { describe, expect, it } from "vitest";
import { ProductAvailability } from "@/generated/prisma/enums";
import { getDispatchDays } from "@/lib/orders/dispatch-time";

describe("getDispatchDays", () => {
  it("returns 2 days for a ready product", () => {
    expect(getDispatchDays({ availability: ProductAvailability.READY, leadTimeDays: null })).toBe(
      2,
    );
  });

  it("ignores the lead time of a ready product", () => {
    expect(getDispatchDays({ availability: ProductAvailability.READY, leadTimeDays: 14 })).toBe(2);
  });

  it("uses the lead time of a made-to-order product", () => {
    expect(
      getDispatchDays({ availability: ProductAvailability.MADE_TO_ORDER, leadTimeDays: 7 }),
    ).toBe(7);
  });

  it.each([1, null])("never promises less than 2 days (lead time %s)", (leadTimeDays) => {
    expect(getDispatchDays({ availability: ProductAvailability.MADE_TO_ORDER, leadTimeDays })).toBe(
      2,
    );
  });
});
