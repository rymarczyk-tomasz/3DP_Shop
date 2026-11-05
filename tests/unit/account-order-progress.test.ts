import { describe, expect, it } from "vitest";
import { OrderStatus } from "@/generated/prisma/enums";
import { orderProgress } from "@/lib/account/order-progress";

const at = (day: number) => new Date(Date.UTC(2026, 9, day, 10));

describe("orderProgress", () => {
  it("dates every reached step from the order events", () => {
    const progress = orderProgress({
      status: OrderStatus.SHIPPED,
      createdAt: at(28),
      paidAt: at(28),
      events: [
        { type: "CREATED", createdAt: at(28) },
        { type: "PAYMENT_STARTED", createdAt: at(28) },
        { type: "PAID", createdAt: at(28) },
        { type: "STATUS_IN_PROGRESS", createdAt: at(29) },
        { type: "STATUS_SHIPPED", createdAt: at(30) },
      ],
    });
    expect(progress).toEqual({
      kind: "steps",
      steps: [
        { done: true, date: at(28) },
        { done: true, date: at(28) },
        { done: true, date: at(29) },
        { done: true, date: at(30) },
        { done: false, date: null },
      ],
    });
  });

  it("marks a skipped step as done without a date", () => {
    const progress = orderProgress({
      status: OrderStatus.SHIPPED,
      createdAt: at(1),
      paidAt: at(2),
      events: [{ type: "STATUS_SHIPPED", createdAt: at(3) }],
    });
    expect(progress.kind === "steps" && progress.steps.map((step) => step.date)).toEqual([
      at(1),
      at(2),
      null,
      at(3),
      null,
    ]);
  });

  it("keeps an unpaid order at the first step", () => {
    const progress = orderProgress({
      status: OrderStatus.AWAITING_PAYMENT,
      createdAt: at(1),
      paidAt: null,
      events: [],
    });
    expect(progress.kind === "steps" && progress.steps.map((step) => step.done)).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it("shows a late payment as paid", () => {
    const progress = orderProgress({
      status: OrderStatus.PAID,
      createdAt: at(1),
      paidAt: null,
      events: [{ type: "LATE_PAYMENT", createdAt: at(5) }],
    });
    expect(progress.kind === "steps" && progress.steps[1]).toEqual({ done: true, date: at(5) });
  });

  it("replaces the bar with the closing status and its latest date", () => {
    expect(
      orderProgress({
        status: OrderStatus.CANCELLED,
        createdAt: at(1),
        paidAt: null,
        events: [{ type: "PAYMENT_EXPIRED", createdAt: at(4) }],
      }),
    ).toEqual({ kind: "closed", status: OrderStatus.CANCELLED, date: at(4) });
    expect(
      orderProgress({
        status: OrderStatus.REFUNDED,
        createdAt: at(1),
        paidAt: at(1),
        events: [],
      }),
    ).toEqual({ kind: "closed", status: OrderStatus.REFUNDED, date: null });
  });
});
