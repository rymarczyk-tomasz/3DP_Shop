"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { adminPaths } from "@/content/pl/admin";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import { searchAdminOrders } from "@/lib/admin/orders";
import { db } from "@/lib/db";
import type { AdminActionResult } from "@/lib/types/admin";
import type { AdminOrderSearchResult } from "@/lib/types/admin-orders";

const searchSchema = z.object({
  phrase: z
    .string()
    .trim()
    .max(100)
    // A single digit is an order number; a single letter would match nearly everything.
    .refine((phrase) => phrase.length >= 2 || parseOrderNumber(phrase) !== null),
});

const searchLimit = { key: "order-search", rule: { limit: 300, windowMs: 15 * 60 * 1000 } };

// A Server Action and not a query string: the phrase is personal data, so it stays out of the
// address, the browser history and the access logs.
export async function searchOrders(
  input: unknown,
): Promise<AdminActionResult<AdminOrderSearchResult>> {
  return runAdminAction(
    { name: "order-search", schema: searchSchema, limit: searchLimit },
    input,
    ({ phrase }) => searchAdminOrders(phrase),
  );
}

const noteSchema = z.object({
  orderId: z.string().min(1).max(64),
  note: z.string().trim().max(2000),
});

export async function saveOrderNote(
  input: unknown,
): Promise<AdminActionResult<{ changed: boolean }, "not_found">> {
  return runAdminAction(
    { name: "order-note", schema: noteSchema, refusals: ["not_found"] },
    input,
    async ({ orderId, note }, context) => {
      const internalNote = note || null;
      const changed = await db.$transaction(async (tx) => {
        const [order] = await tx.$queryRaw<{ internalNote: string | null }[]>`
          SELECT "internalNote" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
        if (!order) throw new AdminActionError("not_found");
        if (order.internalNote === internalNote) return false;
        await tx.order.update({ where: { id: orderId }, data: { internalNote } });
        await tx.orderEvent.create({
          data: { orderId, type: "NOTE_CHANGED", actor: context.actorLabel },
        });
        // Only whether there is a note: the text may name the customer.
        await recordAudit(tx, context, {
          action: "order.note_change",
          entityType: "Order",
          entityId: orderId,
          before: { hasNote: order.internalNote !== null },
          after: { hasNote: internalNote !== null },
        });
        return true;
      });
      if (changed) revalidatePath(`${adminPaths.orders}/[number]`, "page");
      return { changed };
    },
  );
}
