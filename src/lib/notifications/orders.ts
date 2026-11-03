// Order e-mails. Stage 6b replaces this logger with React Email and Nodemailer, without changes
// to the callers. Logs carry the order id only, never personal data (docs/SECURITY.md).

export type OrderNotifications = {
  orderPlaced(orderId: string, accessToken: string): Promise<void>;
  orderPaid(orderId: string): Promise<void>;
  orderCancelled(orderId: string): Promise<void>;
  // To ADMIN_NOTIFY_EMAIL.
  adminLatePayment(orderId: string): Promise<void>;
  adminPaymentProblem(
    orderId: string,
    problem: "amount_mismatch" | "duplicate_payment",
  ): Promise<void>;
};

function log(event: string, orderId: string, detail?: string): Promise<void> {
  console.info(`[notify] ${event} order=${orderId}${detail ? ` ${detail}` : ""}`);
  return Promise.resolve();
}

export const orderNotifications: OrderNotifications = {
  orderPlaced: (orderId) => log("order-placed", orderId),
  orderPaid: (orderId) => log("order-paid", orderId),
  orderCancelled: (orderId) => log("order-cancelled", orderId),
  adminLatePayment: (orderId) => log("admin-late-payment", orderId),
  adminPaymentProblem: (orderId, problem) => log("admin-payment-problem", orderId, problem),
};

// A failed e-mail must never undo an order or a payment. Stage 6b adds retries.
export async function notifySafely(send: () => Promise<void>): Promise<void> {
  try {
    await send();
  } catch (error) {
    console.error("Order notification failed", error instanceof Error ? error.message : error);
  }
}
