"use server";

import {
  changeOf,
  type OrderActionResult,
  orderSchema,
  refuse,
  runOrderAction,
} from "@/lib/admin/run-order-action";
import {
  InvoiceActionError,
  refreshInvoiceNow,
  requestInvoice,
  retryInvoiceNow,
} from "@/lib/invoices/request";
import type { InvoiceOutcome } from "@/lib/types/admin-invoices";
import { companyDetailsSchema } from "@/lib/validation/checkout";
import { z } from "zod";

// Every click may call the provider.
const invoiceLimit = { key: "invoice", rule: { limit: 30, windowMs: 15 * 60 * 1000 } };

async function answer(work: Promise<InvoiceOutcome>): Promise<{ outcome: InvoiceOutcome }> {
  try {
    return { outcome: await work };
  } catch (error) {
    if (error instanceof InvoiceActionError) refuse(error.reason);
    throw error;
  }
}

const requestSchema = orderSchema.extend({ buyer: companyDetailsSchema });

export async function issueOrderInvoice(
  input: unknown,
): OrderActionResult<{ outcome: InvoiceOutcome }> {
  return runOrderAction(
    "order-invoice",
    requestSchema,
    input,
    (data, context) => answer(requestInvoice(data, changeOf(context))),
    invoiceLimit,
  );
}

// The document has to belong to the order on the screen.
const oneInvoiceSchema = orderSchema.extend({ invoiceId: z.string().min(1).max(64) });

export async function retryInvoice(input: unknown): OrderActionResult<{ outcome: InvoiceOutcome }> {
  return runOrderAction(
    "order-invoice-retry",
    oneInvoiceSchema,
    input,
    (data, context) => answer(retryInvoiceNow(data, changeOf(context))),
    invoiceLimit,
  );
}

// Only reads, so it leaves no audit entry; what changed is in the history of the order.
export async function checkInvoice(input: unknown): OrderActionResult<{ outcome: InvoiceOutcome }> {
  return runOrderAction(
    "order-invoice-check",
    oneInvoiceSchema,
    input,
    (data) => answer(refreshInvoiceNow(data)),
    invoiceLimit,
  );
}
