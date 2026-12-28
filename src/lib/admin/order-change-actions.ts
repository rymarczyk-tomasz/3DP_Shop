"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { adminPaths } from "@/content/pl/admin";
import { ShipmentStatus } from "@/generated/prisma/enums";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { findFailedOrderEmails } from "@/lib/admin/order-emails";
import { db } from "@/lib/db";
import { sendCustomerMessage } from "@/lib/notifications/customer-message";
import { deliver } from "@/lib/notifications/orders";
import { cancelOrder } from "@/lib/orders/cancel";
import { confirmBankTransfer } from "@/lib/orders/confirm-transfer";
import {
  markOrderDelivered,
  startOrderProgress,
  type StatusChangeResult,
} from "@/lib/orders/progress";
import { isMockShipmentSwitchEnabled } from "@/lib/shipping/mock-switch";
import {
  manualShipmentSchema,
  recordManualShipment,
  ShipOrderError,
  shipOrder,
  type ShipOrderResult,
} from "@/lib/shipping/ship-order";
import { applyShipmentStatus } from "@/lib/shipping/shipment-status";
import type { AdminActionResult, AdminContext } from "@/lib/types/admin";
import { orderActionRefusals, type OrderActionRefusal } from "@/lib/types/admin-orders";

type OrderActionResult<T = null> = Promise<AdminActionResult<T, OrderActionRefusal>>;

const orderSchema = z.object({ orderId: z.string().min(1).max(64) });

function refuse(code: OrderActionRefusal): never {
  throw new AdminActionError(code);
}

const auditOf = ({ actorId, ip }: AdminContext) => ({ actorId, ip });

// runAdminAction() for one order. Whatever the outcome, the whole panel is read again: the order,
// the lists and the counters in the menu. A refusal usually means the page was out of date.
function runOrderAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
  limit?: { key: string; rule: { limit: number; windowMs: number } },
): OrderActionResult<T> {
  return runAdminAction(
    { name, schema, refusals: orderActionRefusals, limit },
    input,
    async (data, context) => {
      try {
        return await handler(data, context);
      } finally {
        revalidatePath(adminPaths.dashboard, "layout");
      }
    },
  );
}

function expectChanged(result: StatusChangeResult): null {
  if (result === "not_found") refuse("not_found");
  if (result === "not_allowed") refuse("status_changed");
  return null;
}

export async function startProgress(input: unknown): OrderActionResult {
  return runOrderAction("order-progress", orderSchema, input, async ({ orderId }, context) =>
    expectChanged(
      await startOrderProgress(orderId, {
        actorLabel: context.actorLabel,
        audit: auditOf(context),
      }),
    ),
  );
}

export async function markDelivered(input: unknown): OrderActionResult {
  return runOrderAction("order-deliver", orderSchema, input, async ({ orderId }, context) =>
    expectChanged(
      await markOrderDelivered(orderId, {
        actorLabel: context.actorLabel,
        audit: auditOf(context),
      }),
    ),
  );
}

export async function cancel(input: unknown): OrderActionResult {
  return runOrderAction("order-cancel", orderSchema, input, async ({ orderId }, context) => {
    const result = await cancelOrder(orderId, {
      actorLabel: context.actorLabel,
      audit: auditOf(context),
    });
    if (result === "cancelled") return null;
    return refuse(result === "not_cancellable" ? "status_changed" : result);
  });
}

export async function confirmTransfer(input: unknown): OrderActionResult<{ restored: boolean }> {
  return runOrderAction(
    "order-confirm-transfer",
    orderSchema,
    input,
    async ({ orderId }, context) => {
      const result = await confirmBankTransfer(orderId, {
        actorLabel: context.actorLabel,
        audit: auditOf(context),
      });
      if (result === "paid" || result === "late_payment_restored") {
        return { restored: result === "late_payment_restored" };
      }
      return refuse(result === "not_allowed" ? "status_changed" : result);
    },
  );
}

async function shipped(ship: () => Promise<ShipOrderResult>): Promise<{ unweighedSkus: string[] }> {
  try {
    const { kind, warnings } = await ship();
    if (kind === "already_shipped") refuse("already_shipped");
    return { unweighedSkus: warnings.map(({ sku }) => sku) };
  } catch (error) {
    if (error instanceof ShipOrderError) {
      refuse(error.reason === "not_shippable" ? "status_changed" : error.reason);
    }
    throw error;
  }
}

export async function shipWithBroker(
  input: unknown,
): OrderActionResult<{ unweighedSkus: string[] }> {
  return runOrderAction("order-ship", orderSchema, input, ({ orderId }, context) =>
    shipped(() => shipOrder(orderId, { actorLabel: context.actorLabel, audit: auditOf(context) })),
  );
}

const manualSchema = orderSchema.extend(manualShipmentSchema.shape);

export async function shipManually(input: unknown): OrderActionResult<{ unweighedSkus: string[] }> {
  return runOrderAction(
    "order-ship-manual",
    manualSchema,
    input,
    ({ orderId, ...shipment }, context) =>
      shipped(() =>
        recordManualShipment(orderId, shipment, {
          actorLabel: context.actorLabel,
          audit: auditOf(context),
        }),
      ),
  );
}

const messageSchema = orderSchema.extend({
  message: z.string().trim().min(1).max(5000),
});

// A counter of its own: a stolen session must not become a way to write to every customer.
const messageLimit = { key: "order-message", rule: { limit: 30, windowMs: 15 * 60 * 1000 } };

export async function writeToCustomer(input: unknown): OrderActionResult<{ copySent: boolean }> {
  return runOrderAction(
    "order-message",
    messageSchema,
    input,
    async ({ orderId, message }, context) => {
      const order = await db.order.findUnique({
        where: { id: orderId },
        select: { anonymizedAt: true },
      });
      if (!order) refuse("not_found");
      if (order.anonymizedAt) refuse("customer_removed");

      // Before the message leaves, like the CSV export: nothing goes out without a trace. The
      // result is in OrderEvent. Neither holds the text.
      await recordAudit(db, context, {
        action: "order.message_send",
        entityType: "Order",
        entityId: orderId,
      });
      const result = await sendCustomerMessage(orderId, message);
      const failed = result === "failed";
      try {
        await db.orderEvent.create({
          data: {
            orderId,
            type: failed ? "MESSAGE_FAILED" : "MESSAGE_SENT",
            actor: context.actorLabel,
          },
        });
      } catch {
        // The message is out; an error here would make the admin send it twice.
        console.error(`[admin] message event not saved for order ${orderId}`);
      }
      if (failed) refuse("email_failed");
      return { copySent: result === "sent" };
    },
    messageLimit,
  );
}

const resendSchema = orderSchema.extend({ emailId: z.string().min(1).max(64) });

export async function resendEmail(input: unknown): OrderActionResult {
  return runOrderAction(
    "order-email-resend",
    resendSchema,
    input,
    async ({ orderId, emailId }, context) => {
      const order = await db.order.findUnique({
        where: { id: orderId },
        select: { id: true, anonymizedAt: true },
      });
      if (!order) refuse("not_found");
      const email = (await findFailedOrderEmails(order)).find(({ id }) => id === emailId);
      // Sent by the retry job in the meantime, or no longer true for this order.
      if (!email) refuse("email_not_failed");

      await db.$transaction(async (tx) => {
        await tx.orderEvent.create({
          data: { orderId, type: "EMAIL_RESENT", message: email.kind, actor: context.actorLabel },
        });
        await recordAudit(tx, context, {
          action: "order.email_resend",
          entityType: "Order",
          entityId: orderId,
          after: { kind: email.kind },
        });
      });
      const { dedupeKey, kind, returnRequestId } = email;
      const result = await deliver({ dedupeKey, orderId, kind, returnRequestId });
      if (result === "failed") refuse("email_failed");
      // Another admin or the retry job took it a moment earlier.
      if (result === "skipped") refuse("email_not_failed");
      return null;
    },
  );
}

const mockStatusSchema = orderSchema.extend({ status: z.enum(ShipmentStatus) });

// Development only: plays the carrier's notification for a parcel of the mock broker.
export async function switchMockShipment(input: unknown): OrderActionResult {
  if (!isMockShipmentSwitchEnabled()) notFound();
  return runOrderAction(
    "order-mock-shipment",
    mockStatusSchema,
    input,
    async ({ orderId, status }, context) => {
      await db.$transaction(async (tx) => {
        const shipment = await tx.shipment.findUnique({
          where: { orderId },
          select: { id: true, provider: true, status: true },
        });
        if (shipment?.provider !== "mock") return refuse("not_found");
        await applyShipmentStatus(tx, {
          shipmentId: shipment.id,
          orderId,
          status,
          actorLabel: context.actorLabel,
        });
        await recordAudit(tx, context, {
          action: "order.mock_shipment_status",
          entityType: "Order",
          entityId: orderId,
          before: { shipmentStatus: shipment.status },
          after: { shipmentStatus: status },
        });
      });
      return null;
    },
  );
}
