import { describe, expect, it } from "vitest";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import {
  isPendingOrderShown,
  pendingOrderCookieConfig,
  pendingOrderLifetimeSeconds,
  remembersPendingOrder,
} from "@/lib/orders/pending-order-cookie";

const now = new Date("2026-11-04T12:00:00Z");
const waiting = {
  status: OrderStatus.AWAITING_PAYMENT,
  paymentMethod: PaymentMethod.ONLINE,
  paymentDeadlineAt: new Date("2026-11-04T12:30:00Z"),
};

describe("isPendingOrderShown", () => {
  it("shows an online order that still waits for payment before its deadline", () => {
    expect(isPendingOrderShown(waiting, now)).toBe(true);
    expect(isPendingOrderShown({ ...waiting, paymentMethod: PaymentMethod.BLIK }, now)).toBe(true);
    expect(isPendingOrderShown({ ...waiting, paymentDeadlineAt: null }, now)).toBe(true);
  });

  it.each([
    OrderStatus.NEW,
    OrderStatus.PAID,
    OrderStatus.IN_PROGRESS,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
    OrderStatus.CANCELLED,
    OrderStatus.REFUNDED,
  ])("hides an order in status %s", (status) => {
    expect(isPendingOrderShown({ ...waiting, status }, now)).toBe(false);
  });

  it("hides an order past its payment deadline, even before the expiry job cancels it", () => {
    expect(isPendingOrderShown({ ...waiting, paymentDeadlineAt: now }, now)).toBe(false);
    expect(
      isPendingOrderShown({ ...waiting, paymentDeadlineAt: new Date("2026-11-04T11:59:59Z") }, now),
    ).toBe(false);
  });

  it("hides bank transfers, which have their own order page with the transfer details", () => {
    expect(
      isPendingOrderShown({ ...waiting, paymentMethod: PaymentMethod.BANK_TRANSFER }, now),
    ).toBe(false);
    expect(remembersPendingOrder(PaymentMethod.BANK_TRANSFER)).toBe(false);
  });

  it("hides a missing order", () => {
    expect(isPendingOrderShown(null, now)).toBe(false);
  });
});

describe("pendingOrderCookieConfig", () => {
  it("is httpOnly, SameSite=Lax and lasts 24 hours", () => {
    expect(pendingOrderCookieConfig("production").options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: pendingOrderLifetimeSeconds,
    });
    expect(pendingOrderLifetimeSeconds).toBe(24 * 60 * 60);
  });

  it("uses the __Host- prefix with Secure everywhere but the development server", () => {
    expect(pendingOrderCookieConfig("production")).toMatchObject({
      name: "__Host-pending-order",
      options: { secure: true },
    });
    expect(pendingOrderCookieConfig(undefined).options.secure).toBe(true);
    expect(pendingOrderCookieConfig("development")).toMatchObject({
      name: "pending-order",
      options: { secure: false },
    });
  });
});
