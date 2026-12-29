import { describe, expect, it } from "vitest";
import { OrderStatus } from "@/generated/prisma/enums";
import { allowedTransitions, canTransition, type StatusActor } from "@/lib/orders/status";

const { NEW, AWAITING_PAYMENT, PAID, IN_PROGRESS, SHIPPED, DELIVERED, CANCELLED, REFUNDED } =
  OrderStatus;

// The table from docs/ARCHITECTURE.md, written out again so a change to the map fails here.
const documented: Record<OrderStatus, OrderStatus[]> = {
  NEW: [AWAITING_PAYMENT, CANCELLED],
  AWAITING_PAYMENT: [PAID, CANCELLED],
  PAID: [IN_PROGRESS, SHIPPED, REFUNDED],
  IN_PROGRESS: [SHIPPED, REFUNDED],
  SHIPPED: [DELIVERED, REFUNDED],
  DELIVERED: [REFUNDED],
  CANCELLED: [PAID],
  REFUNDED: [],
};

const statuses = Object.values(OrderStatus);
const pairs = statuses.flatMap((from) => statuses.map((to) => [from, to] as const));

describe("canTransition", () => {
  it.each(pairs)("system: %s → %s follows the documented map", (from, to) => {
    expect(canTransition(from, to, "system")).toBe(documented[from].includes(to));
  });

  it.each(pairs.filter(([from, to]) => !(from === CANCELLED && to === PAID)))(
    "admin: %s → %s follows the documented map",
    (from, to) => {
      expect(canTransition(from, to, "admin")).toBe(documented[from].includes(to));
    },
  );

  it("lets only the system revive a cancelled order after a late payment", () => {
    expect(canTransition(CANCELLED, PAID, "system")).toBe(true);
    expect(canTransition(CANCELLED, PAID, "admin")).toBe(false);
  });

  it("lets the customer only cancel an unpaid order", () => {
    for (const [from, to] of pairs) {
      const allowed = to === CANCELLED && (from === NEW || from === AWAITING_PAYMENT);
      expect(canTransition(from, to, "customer")).toBe(allowed);
    }
  });

  it.each(["system", "admin", "customer"] as StatusActor[])(
    "never lets %s cancel a paid order",
    (actor) => {
      for (const from of [PAID, IN_PROGRESS, SHIPPED, DELIVERED]) {
        expect(canTransition(from, CANCELLED, actor)).toBe(false);
      }
    },
  );

  it("keeps a status from moving to itself", () => {
    for (const status of statuses) {
      expect(canTransition(status, status, "system")).toBe(false);
    }
  });
});

describe("allowedTransitions", () => {
  it("offers the admin no way out of a cancelled or refunded order", () => {
    expect(allowedTransitions(CANCELLED, "admin")).toEqual([]);
    expect(allowedTransitions(REFUNDED, "admin")).toEqual([]);
  });

  it("offers the admin the next steps of a paid order", () => {
    expect(allowedTransitions(PAID, "admin")).toEqual([IN_PROGRESS, SHIPPED, REFUNDED]);
    expect(allowedTransitions(NEW, "system")).toEqual([AWAITING_PAYMENT, CANCELLED]);
  });
});
