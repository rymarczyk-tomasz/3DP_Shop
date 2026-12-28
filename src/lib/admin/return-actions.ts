"use server";

import { z } from "zod";
import { ReturnEvidence } from "@/generated/prisma/enums";
import {
  changeOf,
  type OrderActionResult,
  refuse,
  runOrderAction,
} from "@/lib/admin/run-order-action";
import {
  closeReturn,
  decideReturn,
  holdReturnRefund,
  recordReturnEvidence,
  type ReturnChangeResult,
} from "@/lib/returns/decide-return";

const returnSchema = z.object({ returnId: z.string().min(1).max(64) });

function expectChanged(result: ReturnChangeResult): null {
  if (result === "not_found") refuse("return_not_found");
  if (result === "not_allowed") refuse("return_changed");
  return null;
}

const decisionSchema = returnSchema.extend({
  accept: z.boolean(),
  message: z.string().trim().min(1).max(5000),
});

export async function decideOnReturn(input: unknown): OrderActionResult {
  return runOrderAction("return-decide", decisionSchema, input, async (data, context) =>
    expectChanged(await decideReturn(data.returnId, data, changeOf(context))),
  );
}

const holdSchema = returnSchema.extend({ hold: z.boolean() });

export async function setReturnHold(input: unknown): OrderActionResult {
  return runOrderAction("return-hold", holdSchema, input, async (data, context) =>
    expectChanged(await holdReturnRefund(data.returnId, data, changeOf(context))),
  );
}

const evidenceSchema = returnSchema.extend({ evidence: z.enum(ReturnEvidence) });

export async function addReturnEvidence(input: unknown): OrderActionResult {
  return runOrderAction("return-evidence", evidenceSchema, input, async (data, context) =>
    expectChanged(await recordReturnEvidence(data.returnId, data, changeOf(context))),
  );
}

export async function closeReturnRequest(input: unknown): OrderActionResult {
  return runOrderAction("return-close", returnSchema, input, async ({ returnId }, context) =>
    expectChanged(await closeReturn(returnId, changeOf(context))),
  );
}
