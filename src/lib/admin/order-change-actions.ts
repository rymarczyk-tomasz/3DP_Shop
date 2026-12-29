"use server";

import { notFound } from "next/navigation";
import { z } from "zod";
import { ShipmentStatus } from "@/generated/prisma/enums";
import { recordAudit } from "@/lib/admin/audit";
import { customerMessageField, customerMessageLimit } from "@/lib/admin/customer-message";
import { findFailedOrderEmails } from "@/lib/admin/order-emails";
import {
  changeOf,
  type OrderActionResult,
  orderSchema,
  refuse,
  runOrderAction,
} from "@/lib/admin/run-order-action";
import { runAfterResponse } from "@/lib/after-response";
import { db } from "@/lib/db";
import { sendCustomerMessage } from "@/lib/notifications/customer-message";
import { deliver, deliverAll } from "@/lib/notifications/orders";
import { cancelOrder } from "@/lib/orders/cancel";
import { correctOrder, OrderCorrectionError } from "@/lib/orders/correct-order";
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
import { orderCorrectionSchema } from "@/lib/validation/order-correction";
import type { AdminContext } from "@/lib/types/admin";

function expectChanged(result: StatusChangeResult): null {
  if (result === "not_found") refuse("not_found");
  if (result === "not_allowed") refuse("status_changed");
  return null;
}

export async function startProgress(input: unknown): OrderActionResult {
  return runOrderAction("order-progress", orderSchema, input, async ({ orderId }, context) =>
    expectChanged(await startOrderProgress(orderId, changeOf(context))),
  );
}

export async function markDelivered(input: unknown): OrderActionResult {
  return runOrderAction("order-deliver", orderSchema, input, async ({ orderId }, context) =>
    expectChanged(await markOrderDelivered(orderId, changeOf(context))),
  );
}

export async function cancel(input: unknown): OrderActionResult {
  return runOrderAction("order-cancel", orderSchema, input, async ({ orderId }, context) => {
    const result = await cancelOrder(orderId, changeOf(context));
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
      const result = await confirmBankTransfer(orderId, changeOf(context));
      if (result === "paid" || result === "late_payment_restored") {
        return { restored: result === "late_payment_restored" };
      }
      return refuse(result === "not_allowed" ? "status_changed" : result);
    },
  );
}

// The delivery method and the amounts stay; the rest is checked like at the checkout.
export async function correctCustomerData(input: unknown): OrderActionResult<{ version: string }> {
  return runOrderAction("order-correct", orderCorrectionSchema, input, async (data, context) => {
    try {
      const { version, emails } = await correctOrder(data, changeOf(context));
      await runAfterResponse(() => deliverAll(emails));
      return { version };
    } catch (error) {
      if (error instanceof OrderCorrectionError) refuse(error.reason);
      throw error;
    }
  });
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
    shipped(() => shipOrder(orderId, changeOf(context))),
  );
}

const manualSchema = orderSchema.extend(manualShipmentSchema.shape);

export async function shipManually(input: unknown): OrderActionResult<{ unweighedSkus: string[] }> {
  return runOrderAction(
    "order-ship-manual",
    manualSchema,
    input,
    ({ orderId, ...shipment }, context) =>
      shipped(() => recordManualShipment(orderId, shipment, changeOf(context))),
  );
}

// The e-mail is out by now, so an error here must not make the admin send it twice.
async function recordSentEvent(
  event: { orderId: string; type: string; message?: string },
  { actorLabel }: AdminContext,
): Promise<void> {
  try {
    await db.orderEvent.create({ data: { ...event, actor: actorLabel } });
  } catch {
    console.error(`[admin] ${event.type} event not saved for order ${event.orderId}`);
  }
}

const messageSchema = orderSchema.extend({
  message: customerMessageField,
});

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
      await recordSentEvent({ orderId, type: failed ? "MESSAGE_FAILED" : "MESSAGE_SENT" }, context);
      if (failed) refuse("email_failed");
      return { copySent: result === "sent" };
    },
    customerMessageLimit,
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

      await recordAudit(db, context, {
        action: "order.email_resend",
        entityType: "Order",
        entityId: orderId,
        after: { kind: email.kind },
      });
      const { dedupeKey, kind, returnRequestId } = email;
      const result = await deliver({ dedupeKey, orderId, kind, returnRequestId });
      if (result === "failed") refuse("email_failed");
      // Another admin or the retry job took it a moment earlier.
      if (result === "skipped") refuse("email_not_failed");
      await recordSentEvent({ orderId, type: "EMAIL_RESENT", message: kind }, context);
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
