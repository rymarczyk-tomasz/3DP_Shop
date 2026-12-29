import { describe, expect, it } from "vitest";
import { OrderStatus, ReturnStatus, ReturnType } from "@/generated/prisma/enums";
import {
  checkRequestedItems,
  deliveredAtFrom,
  lateWithdrawalAfter,
  remainingQuantities,
  reportWindow,
  returnWindow,
} from "@/lib/returns/eligibility";
import { returnRequestSchema } from "@/lib/validation/returns";

const day = 24 * 60 * 60 * 1000;
const delivered = new Date(Date.UTC(2026, 9, 1, 12));

describe("returnWindow", () => {
  it("allows a withdrawal for 14 days after delivery and any time before it", () => {
    const at = (days: number) => new Date(delivered.getTime() + days * day);
    const status = OrderStatus.DELIVERED;
    expect(returnWindow(ReturnType.WITHDRAWAL, { status, deliveredAt: delivered }, at(13))).toEqual(
      {
        open: true,
        deadline: at(14),
      },
    );
    expect(returnWindow(ReturnType.WITHDRAWAL, { status, deliveredAt: delivered }, at(14))).toEqual(
      {
        open: false,
        reason: "expired",
      },
    );
    expect(
      returnWindow(
        ReturnType.WITHDRAWAL,
        { status: OrderStatus.SHIPPED, deliveredAt: null },
        at(90),
      ),
    ).toEqual({ open: true, deadline: null });
  });

  it("allows a complaint for two years after delivery", () => {
    const status = OrderStatus.DELIVERED;
    const deadline = new Date(Date.UTC(2028, 9, 1, 12));
    expect(
      returnWindow(
        ReturnType.COMPLAINT,
        { status, deliveredAt: delivered },
        new Date(deadline.getTime() - 1),
      ),
    ).toEqual({ open: true, deadline });
    expect(
      returnWindow(ReturnType.COMPLAINT, { status, deliveredAt: delivered }, deadline).open,
    ).toBe(false);
  });

  it("closes unpaid, cancelled and refunded orders", () => {
    for (const status of [
      OrderStatus.NEW,
      OrderStatus.AWAITING_PAYMENT,
      OrderStatus.CANCELLED,
      OrderStatus.REFUNDED,
    ]) {
      expect(returnWindow(ReturnType.COMPLAINT, { status, deliveredAt: null }, delivered)).toEqual({
        open: false,
        reason: "status",
      });
    }
  });
});

describe("reportWindow", () => {
  const at = (days: number) => new Date(delivered.getTime() + days * day);
  const order = { status: OrderStatus.DELIVERED, deliveredAt: delivered };
  // Delivered on 1 October, so 15 October until midnight in Poland (UTC+2).
  const lastMoment = new Date(Date.UTC(2026, 9, 15, 22) - 1);

  it("counts calendar days across a clock change", () => {
    const deliveredAt = new Date("2026-10-20T21:30:00Z");
    expect(reportWindow(ReturnType.WITHDRAWAL, { ...order, deliveredAt }, deliveredAt)).toEqual({
      open: true,
      deadline: new Date(Date.parse("2026-11-03T23:00:00Z") - 1),
      late: false,
    });
  });

  it("takes a withdrawal after its 14 days, marked as late, while a complaint is possible", () => {
    const window = (now: Date) => reportWindow(ReturnType.WITHDRAWAL, order, now);
    expect(window(at(13))).toEqual({ open: true, deadline: lastMoment, late: false });
    // The whole last day counts, in Poland.
    expect(window(lastMoment)).toMatchObject({ late: false });
    expect(window(new Date(lastMoment.getTime() + 1))).toMatchObject({ late: true });
    expect(window(at(40))).toEqual({ open: true, deadline: lastMoment, late: true });
    expect(reportWindow(ReturnType.WITHDRAWAL, order, at(3 * 365)).open).toBe(false);
  });

  it("keeps the end of the complaint period and the closed statuses", () => {
    expect(reportWindow(ReturnType.COMPLAINT, order, at(3 * 365)).open).toBe(false);
    for (const status of [OrderStatus.AWAITING_PAYMENT, OrderStatus.REFUNDED]) {
      expect(reportWindow(ReturnType.WITHDRAWAL, { ...order, status }, at(40))).toEqual({
        open: false,
        reason: "status",
      });
    }
  });

  it("tells the owner when a withdrawal was late", () => {
    const type = ReturnType.WITHDRAWAL;
    expect(lateWithdrawalAfter({ type, createdAt: at(15) }, delivered)).toEqual(lastMoment);
    expect(lateWithdrawalAfter({ type, createdAt: at(13) }, delivered)).toBeNull();
    expect(lateWithdrawalAfter({ type, createdAt: at(15) }, null)).toBeNull();
    expect(
      lateWithdrawalAfter({ type: ReturnType.COMPLAINT, createdAt: at(15) }, delivered),
    ).toBeNull();
  });
});

describe("remainingQuantities and checkRequestedItems", () => {
  const items = [
    { id: "a", quantity: 3 },
    { id: "b", quantity: 1 },
  ];

  it("subtracts earlier requests of the same type, rejected ones excepted", () => {
    const previous = [
      {
        type: ReturnType.WITHDRAWAL,
        status: ReturnStatus.NEW,
        items: [{ orderItemId: "a", quantity: 2 }],
      },
      {
        type: ReturnType.WITHDRAWAL,
        status: ReturnStatus.REJECTED,
        items: [{ orderItemId: "b", quantity: 1 }],
      },
      {
        type: ReturnType.COMPLAINT,
        status: ReturnStatus.NEW,
        items: [{ orderItemId: "a", quantity: 3 }],
      },
    ];
    const remaining = remainingQuantities(ReturnType.WITHDRAWAL, items, previous);
    expect(Object.fromEntries(remaining)).toEqual({ a: 1, b: 1 });

    expect(checkRequestedItems([{ orderItemId: "a", quantity: 1 }], remaining)).toEqual({
      ok: true,
    });
    // Two lines for one item add up.
    expect(
      checkRequestedItems(
        [
          { orderItemId: "a", quantity: 1 },
          { orderItemId: "a", quantity: 1 },
        ],
        remaining,
      ),
    ).toEqual({ ok: false, reason: "too_many" });
    expect(checkRequestedItems([{ orderItemId: "zzz", quantity: 1 }], remaining)).toEqual({
      ok: false,
      reason: "unknown_item",
    });
  });

  it("dates delivery from the first STATUS_DELIVERED event", () => {
    expect(
      deliveredAtFrom([
        { type: "STATUS_SHIPPED", createdAt: new Date(1) },
        { type: "STATUS_DELIVERED", createdAt: new Date(3) },
        { type: "STATUS_DELIVERED", createdAt: new Date(2) },
      ]),
    ).toEqual(new Date(2));
    expect(deliveredAtFrom([])).toBeNull();
  });
});

describe("returnRequestSchema", () => {
  it("drops zero lines, needs one item and a description for a complaint", () => {
    const items = [
      { orderItemId: "a", quantity: "1" },
      { orderItemId: "b", quantity: 0 },
    ];
    expect(returnRequestSchema.parse({ type: "WITHDRAWAL", items, reason: "" })).toEqual({
      type: "WITHDRAWAL",
      items: [{ orderItemId: "a", quantity: 1 }],
      reason: null,
    });
    expect(
      returnRequestSchema.safeParse({
        type: "WITHDRAWAL",
        items: [{ orderItemId: "a", quantity: 0 }],
        reason: "",
      }).success,
    ).toBe(false);
    expect(
      returnRequestSchema.safeParse({ type: "COMPLAINT", items, reason: "pękło" }).success,
    ).toBe(false);
    expect(
      returnRequestSchema.safeParse({
        type: "COMPLAINT",
        items,
        reason: "Pękł magnes po tygodniu.",
      }).success,
    ).toBe(true);
    // The parsed value passes again (the form sends it to the server).
    const once = returnRequestSchema.parse({ type: "WITHDRAWAL", items, reason: "" });
    expect(returnRequestSchema.parse(once)).toEqual(once);
  });
});
