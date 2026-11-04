import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";

// Remembers the last order with an online payment, so a customer who leaves the payment page
// with "back" finds it again in the cart and at checkout. The value is the order's access
// token, the same key as the link on the order page: no order id, no personal data.

export const pendingOrderLifetimeSeconds = 24 * 60 * 60;

export type PendingOrderCookieConfig = {
  name: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: "/";
    maxAge: number;
  };
};

// Same rules as the cart cookie (src/lib/cart/cart-cookie.ts): the __Host- prefix and Secure
// everywhere except the development server, which iPhones reach over plain http.
export function pendingOrderCookieConfig(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): PendingOrderCookieConfig {
  const isDevelopment = nodeEnv === "development";
  return {
    name: isDevelopment ? "pending-order" : "__Host-pending-order",
    options: {
      httpOnly: true,
      secure: !isDevelopment,
      sameSite: "lax",
      path: "/",
      maxAge: pendingOrderLifetimeSeconds,
    },
  };
}

export function remembersPendingOrder(method: PaymentMethod): boolean {
  return method === PaymentMethod.ONLINE || method === PaymentMethod.BLIK;
}

export type PendingOrderState = {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentDeadlineAt: Date | null;
};

// The banner shows only while the order still waits for an online payment that can be made.
// Paid, cancelled or past its deadline: no banner, and the cookie goes.
export function isPendingOrderShown(order: PendingOrderState | null, now = new Date()): boolean {
  if (!order) return false;
  return (
    order.status === OrderStatus.AWAITING_PAYMENT &&
    remembersPendingOrder(order.paymentMethod) &&
    (order.paymentDeadlineAt === null || order.paymentDeadlineAt > now)
  );
}
