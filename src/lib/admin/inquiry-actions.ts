"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { adminPaths } from "@/content/pl/admin";
import type { Prisma } from "@/generated/prisma/client";
import { RequestStatus } from "@/generated/prisma/enums";
import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { customerMessageLimit } from "@/lib/admin/customer-message";
import { db } from "@/lib/db";
import { eraseInquiries } from "@/lib/inquiries/inquiries";
import { removeInquiryPhotos } from "@/lib/inquiries/photos";
import { sendInquiryReply } from "@/lib/notifications/customer-message";
import type { RateLimitRule } from "@/lib/rate-limit";
import type { AdminActionResult, AdminContext } from "@/lib/types/admin";
import { inquiryActionRefusals, type InquiryActionRefusal } from "@/lib/types/admin-inquiries";
import {
  deleteInquirySchema,
  inquiryNoteSchema,
  inquiryReplySchema,
  inquiryStatusSchema,
} from "@/lib/validation/admin-inquiries";

type InquiryActionResult<T = null> = Promise<AdminActionResult<T, InquiryActionRefusal>>;

function refuse(code: InquiryActionRefusal): never {
  throw new AdminActionError(code);
}

// AuditLog says what changed and never quotes the customer, the note or the reply.
const audited = (id: string) => ({ entityType: "CustomRequest", entityId: id });

// runAdminAction() for one inquiry. Whatever the outcome, its page and the lists are read again.
function runInquiryAction<S extends z.ZodType, T>(
  name: string,
  schema: S,
  input: unknown,
  handler: (data: z.output<S>, context: AdminContext) => Promise<T>,
  limit?: { key: string; rule: RateLimitRule },
): InquiryActionResult<T> {
  return runAdminAction(
    { name, schema, refusals: inquiryActionRefusals, limit },
    input,
    async (data, context) => {
      try {
        return await handler(data, context);
      } finally {
        revalidatePath(adminPaths.requests, "layout");
      }
    },
  );
}

async function lockInquiry(tx: Prisma.TransactionClient, id: string) {
  const [inquiry] = await tx.$queryRaw<
    { status: RequestStatus; adminNote: string | null; orderId: string | null }[]
  >`SELECT "status", "adminNote", "orderId" FROM "CustomRequest" WHERE "id" = ${id} FOR UPDATE`;
  return inquiry ?? null;
}

async function changeStatus(id: string, status: RequestStatus, actor: AuditActor) {
  return db.$transaction(async (tx) => {
    const inquiry = await lockInquiry(tx, id);
    if (!inquiry) return refuse("not_found");
    if (inquiry.status === status) return;
    await tx.customRequest.update({ where: { id }, data: { status } });
    await recordAudit(tx, actor, {
      action: "inquiry.status_change",
      ...audited(id),
      before: { status: inquiry.status },
      after: { status },
    });
  });
}

export async function setInquiryStatus(input: unknown): InquiryActionResult {
  return runInquiryAction(
    "inquiry-status",
    inquiryStatusSchema,
    input,
    async ({ inquiryId, status }, context) => {
      await changeStatus(inquiryId, status, context);
      return null;
    },
  );
}

// The note and the order the inquiry led to.
export async function saveInquiryNote(input: unknown): InquiryActionResult {
  return runInquiryAction(
    "inquiry-note",
    inquiryNoteSchema,
    input,
    async ({ inquiryId, note, orderNumber }, context) =>
      db.$transaction(async (tx) => {
        const inquiry = await lockInquiry(tx, inquiryId);
        if (!inquiry) refuse("not_found");
        const order =
          orderNumber === null
            ? null
            : await tx.order.findFirst({
                // One without its customer's data would not keep the inquiry anyway.
                where: { number: orderNumber, anonymizedAt: null },
                select: { id: true },
              });
        if (orderNumber !== null && !order) refuse("order_not_found");

        const changed = { adminNote: note || null, orderId: order?.id ?? null };
        await tx.customRequest.update({ where: { id: inquiryId }, data: changed });
        const facts = ({ adminNote, orderId }: typeof changed) => ({
          hasNote: adminNote !== null,
          orderId,
        });
        await recordAudit(tx, context, {
          action: "inquiry.note_change",
          ...audited(inquiryId),
          before: facts(inquiry),
          after: facts(changed),
        });
        return null;
      }),
  );
}

export async function replyToInquiry(input: unknown): InquiryActionResult<{ copySent: boolean }> {
  return runInquiryAction(
    "inquiry-reply",
    inquiryReplySchema,
    input,
    async ({ inquiryId, message, quoteSent }, context) => {
      const inquiry = await db.customRequest.findUnique({
        where: { id: inquiryId },
        select: { id: true, number: true, email: true },
      });
      if (!inquiry) refuse("not_found");

      // Before the message leaves, like a message about an order: nothing goes out without a trace.
      await recordAudit(db, context, { action: "inquiry.reply", ...audited(inquiryId) });
      const result = await sendInquiryReply(inquiry, message);
      if (result === "failed") refuse("email_failed");

      // The e-mail is out: a failure from here on must not make the admin send it again.
      try {
        await db.customRequest.updateMany({
          where: { id: inquiryId },
          data: { repliedAt: new Date() },
        });
        if (quoteSent) await changeStatus(inquiryId, RequestStatus.QUOTE_SENT, context);
      } catch (error) {
        console.error(
          `[admin] reply to inquiry ${inquiryId} not recorded`,
          error instanceof Error ? error.name : "unknown",
        );
      }
      return { copySent: result === "sent" };
    },
    customerMessageLimit,
  );
}

// For spam, and for a person who asks to be forgotten before ordering anything: with the photos.
export async function deleteInquiry(input: unknown): InquiryActionResult {
  return runInquiryAction(
    "inquiry-delete",
    deleteInquirySchema,
    input,
    async ({ inquiryId }, context) => {
      const photos = await db.$transaction(async (tx) => {
        if (!(await lockInquiry(tx, inquiryId))) refuse("not_found");
        const erased = await eraseInquiries(tx, { id: inquiryId });
        await recordAudit(tx, context, {
          action: "inquiry.delete",
          ...audited(inquiryId),
          before: { photos: erased.length },
        });
        return erased;
      });
      await removeInquiryPhotos(photos);
      return null;
    },
  );
}
