import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
}));

import type { Prisma } from "@/generated/prisma/client";
import { getDashboard } from "@/lib/admin/dashboard";
import { refundOrder } from "@/lib/admin/refund-actions";
import {
  addReturnEvidence,
  closeReturnRequest,
  decideOnReturn,
  setReturnHold,
} from "@/lib/admin/return-actions";
import { getAdminReturn, listAdminReturns } from "@/lib/admin/returns";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { anonymizeOrder } from "@/lib/orders/anonymize";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

const domain = "admin-returns.example.com";
const emailHmac = "admin-returns-test";
const letter = "Prosimy odesłać towar na adres sklepu.";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let customer: { cookie: string };
let mails: MailMessage[] = [];
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

async function removeFixtures() {
  await removeOrders(emailHmac);
  await removeUsers(`@${domain}`);
}

beforeAll(async () => {
  await removeFixtures();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  customer = await signedInCustomer();
});
afterAll(removeFixtures);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip: "203.0.113.91", cookie });
};

beforeEach(async () => {
  vi.restoreAllMocks();
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  actAs(admin.cookie);
});

async function newRequest(data: Partial<Prisma.ReturnRequestUncheckedCreateInput> = {}) {
  const order = await createPaidOrder({ emailHmac, domain }, { status: "DELIVERED" });
  const saved = await db.returnRequest.create({
    data: {
      orderId: order.id,
      type: "WITHDRAWAL",
      items: [{ orderItemId: `${order.id}-holder`, quantity: 2 }],
      ...data,
    },
  });
  return { order, returnId: saved.id, number: saved.number };
}
const state = (id: string) =>
  db.returnRequest.findUniqueOrThrow({ where: { id }, include: { refunds: true } });
const eventTypes = async (orderId: string) =>
  (await db.orderEvent.findMany({ where: { orderId }, orderBy: { createdAt: "asc" } })).map(
    ({ type }) => type,
  );
const changed = { ok: true, data: null };
const refused = (error: string) => ({ ok: false, error });

const refundFor = (
  orderId: string,
  returnRequestId: string,
  seenRefundCount = 0,
  quantity = 2,
) => ({
  orderId,
  what: {
    kind: "order",
    selections: [{ orderItemId: `${orderId}-holder`, quantity }],
    includeShipping: false,
    returnRequestId,
  },
  seenRefundCount,
  seenAmountGross: quantity === 2 ? 6667 : 3333,
});

describe("return actions", () => {
  it("are for admins only, and need a message", async () => {
    const { returnId } = await newRequest();
    for (const cookie of [undefined, customer.cookie]) {
      actAs(cookie);
      for (const answer of [
        await decideOnReturn({ returnId, accept: true, message: letter }),
        await setReturnHold({ returnId, hold: true }),
        await addReturnEvidence({ returnId, evidence: "GOODS" }),
        await closeReturnRequest({ returnId }),
      ]) {
        expect(answer).toEqual(refused("unauthorized"));
      }
    }
    actAs(admin.cookie);
    await expect(decideOnReturn({ returnId, accept: true, message: "  " })).resolves.toEqual(
      refused("invalid_input"),
    );
    await expect(
      decideOnReturn({ returnId: "missing", accept: true, message: letter }),
    ).resolves.toEqual(refused("return_not_found"));
    await expect(state(returnId)).resolves.toMatchObject({ status: "NEW", decidedAt: null });
  });

  it("decide once and write to the customer once, even when two admins click", async () => {
    const { order, returnId, number } = await newRequest();
    const answers = await Promise.all([
      decideOnReturn({ returnId, accept: true, message: letter }),
      decideOnReturn({ returnId, accept: false, message: "Nie." }),
    ]);
    expect(answers).toContainEqual(changed);
    expect(answers).toContainEqual(refused("return_changed"));
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe(order.email);
    const saved = await state(returnId);
    expect(mails[0]!.text).toContain(saved.decisionMessage);
    expect((await getAdminReturn(number))!.actions.decide).toBe(false);
    // The letter belongs to the customer's data, so it is not copied to the audit log.
    const audits = await db.auditLog.findMany({ where: { entityId: returnId } });
    expect(audits).toHaveLength(1);
    expect(JSON.stringify(audits)).not.toContain(saved.decisionMessage);
  });

  it("reject with a reason, after which nothing can be refunded for the request", async () => {
    const { order, returnId } = await newRequest({ type: "COMPLAINT" });
    await expect(
      decideOnReturn({ returnId, accept: false, message: "Uszkodzenie mechaniczne." }),
    ).resolves.toEqual(changed);
    expect(mails[0]!.text).toContain("Uszkodzenie mechaniczne.");
    await expect(refundOrder(refundFor(order.id, returnId))).resolves.toEqual(
      refused("status_changed"),
    );
    await expect(closeReturnRequest({ returnId })).resolves.toEqual(refused("return_changed"));
  });
});

describe("a refund of a return request", () => {
  it("settles the accepted request, once", async () => {
    const { order, returnId, number } = await newRequest();
    await expect(refundOrder(refundFor(order.id, returnId))).resolves.toEqual(
      refused("status_changed"),
    );
    await decideOnReturn({ returnId, accept: true, message: letter });
    await expect(refundOrder(refundFor(order.id, returnId))).resolves.toEqual({
      ok: true,
      data: { outcome: "succeeded" },
    });
    await expect(state(returnId)).resolves.toMatchObject({
      status: "REFUNDED",
      refunds: [{ status: "SUCCEEDED", amountGross: 6667 }],
    });
    await expect(refundOrder(refundFor(order.id, returnId, 1, 1))).resolves.toEqual(
      refused("status_changed"),
    );
    const view = (await getAdminReturn(number))!;
    expect(view).toMatchObject({ status: "REFUNDED", deadline: null });
    expect(view.refunds.refunds).toHaveLength(1);
    // Part of the order stays with the customer.
    await expect(db.order.findUnique({ where: { id: order.id } })).resolves.toMatchObject({
      status: "DELIVERED",
    });
  });

  it("has to hold every piece the request names", async () => {
    const { order, returnId } = await newRequest({ status: "ACCEPTED" });
    const base = refundFor(order.id, returnId);
    const stand = { orderItemId: `${order.id}-stand`, quantity: 1 };
    for (const [what, seenAmountGross] of [
      [{ ...base.what, selections: [stand] }, 5000],
      [{ ...base.what, selections: [], includeShipping: true }, 1500],
      [{ ...base.what, selections: [{ ...base.what.selections[0]!, quantity: 1 }, stand] }, 8333],
    ] as const) {
      await expect(refundOrder({ ...base, what, seenAmountGross })).resolves.toEqual(
        refused("refund_not_covering"),
      );
    }
    await expect(state(returnId)).resolves.toMatchObject({ status: "ACCEPTED", refunds: [] });
    const more = { ...base.what, selections: [...base.what.selections, stand] };
    await expect(
      refundOrder({ ...base, what: more, seenAmountGross: 11_667 }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("does not count a piece whose other refund may still fail", async () => {
    const { order, returnId } = await newRequest({ status: "ACCEPTED" });
    const other = (status: "PENDING" | "SUCCEEDED") => ({
      orderId: order.id,
      paymentId: order.payments[0]!.id,
      amountGross: 6667,
      items: [{ orderItemId: `${order.id}-holder`, quantity: 2, amountGross: 6667 }],
      status,
      externalId: `other-${returnId}`,
    });
    const { id } = await db.refund.create({ data: other("PENDING") });
    // One holder is left, while the request names two.
    const rest = { ...refundFor(order.id, returnId, 1, 1), seenAmountGross: 3333 };
    await expect(refundOrder(rest)).resolves.toEqual(refused("refund_not_covering"));
    await db.refund.update({ where: { id }, data: { status: "SUCCEEDED" } });
    await expect(refundOrder(rest)).resolves.toMatchObject({ ok: true });
  });

  it("cannot name a request of another order", async () => {
    const { order } = await newRequest();
    const other = await newRequest();
    await decideOnReturn({ returnId: other.returnId, accept: true, message: letter });
    await expect(refundOrder(refundFor(order.id, other.returnId))).resolves.toEqual(
      refused("status_changed"),
    );
    await expect(db.refund.count({ where: { orderId: order.id } })).resolves.toBe(0);
  });

  it("may be replaced by a repair or a replacement", async () => {
    const { order, returnId } = await newRequest({ type: "COMPLAINT", status: "ACCEPTED" });
    await expect(closeReturnRequest({ returnId })).resolves.toEqual(changed);
    await expect(state(returnId)).resolves.toMatchObject({ status: "REFUNDED", refunds: [] });
    expect(await eventTypes(order.id)).toEqual(["RETURN_CLOSED"]);
    expect(mails).toEqual([]);
  });
});

describe("holding a refund", () => {
  it("ends with the proof of sending, and the goods may still follow", async () => {
    const { returnId, number } = await newRequest();
    await expect(setReturnHold({ returnId, hold: true })).resolves.toEqual(changed);
    await expect(setReturnHold({ returnId, hold: true })).resolves.toEqual(
      refused("return_changed"),
    );
    expect((await getAdminReturn(number))!.deadline).toEqual({ kind: "held" });

    await expect(addReturnEvidence({ returnId, evidence: "PROOF_OF_SENDING" })).resolves.toEqual(
      changed,
    );
    const { returnEvidenceAt } = await state(returnId);
    expect((await getAdminReturn(number))!.deadline).toMatchObject({ kind: "refund" });
    await expect(addReturnEvidence({ returnId, evidence: "GOODS" })).resolves.toEqual(changed);
    await expect(state(returnId)).resolves.toMatchObject({
      returnEvidence: "GOODS",
      returnEvidenceAt,
    });
    await expect(addReturnEvidence({ returnId, evidence: "PROOF_OF_SENDING" })).resolves.toEqual(
      refused("return_changed"),
    );
    await expect(setReturnHold({ returnId, hold: false })).resolves.toEqual(
      refused("return_changed"),
    );
  });

  it("and refunding exclude each other", async () => {
    const { order, returnId, number } = await newRequest({ status: "ACCEPTED" });
    await setReturnHold({ returnId, hold: true });
    expect((await getAdminReturn(number))!.actions.refund).toBe(false);
    await expect(refundOrder(refundFor(order.id, returnId))).resolves.toEqual(
      refused("status_changed"),
    );
    // Not from the order's page either, except for the piece the request does not name.
    const { returnRequestId, ...fromOrder } = refundFor(order.id, returnId).what;
    expect(returnRequestId).toBe(returnId);
    await expect(
      refundOrder({ ...refundFor(order.id, returnId), what: fromOrder }),
    ).resolves.toEqual(refused("refund_on_hold"));
    await expect(
      refundOrder({
        ...refundFor(order.id, returnId, 0, 1),
        what: { ...fromOrder, selections: [{ ...fromOrder.selections[0]!, quantity: 1 }] },
      }),
    ).resolves.toMatchObject({ ok: true });
    await setReturnHold({ returnId, hold: false });
    // A refund on its way: the request is still ACCEPTED.
    await db.refund.create({
      data: {
        orderId: order.id,
        paymentId: order.payments[0]!.id,
        returnRequestId: returnId,
        amountGross: 6667,
        items: [],
        externalId: `on-the-way-${returnId}`,
      },
    });
    await expect(setReturnHold({ returnId, hold: true })).resolves.toEqual(
      refused("return_changed"),
    );
  });

  it("shows the day the goods arrived, not the day of the proof", async () => {
    const proof = new Date(Date.now() - 5 * 86_400_000);
    const { returnId, number } = await newRequest({
      refundHeldAt: proof,
      returnEvidence: "PROOF_OF_SENDING",
      returnEvidenceAt: proof,
    });
    await addReturnEvidence({ returnId, evidence: "GOODS" });
    await expect(state(returnId)).resolves.toMatchObject({ returnEvidenceAt: proof });
    const shown = (await getAdminReturn(number))!.returnEvidenceAt!;
    expect(shown.getTime()).toBeGreaterThan(proof.getTime());
  });

  it("is not possible for a complaint", async () => {
    const { returnId } = await newRequest({ type: "COMPLAINT" });
    await expect(setReturnHold({ returnId, hold: true })).resolves.toEqual(
      refused("return_changed"),
    );
  });
});

describe("lists", () => {
  it("show open requests by deadline and move settled ones to the closed tab", async () => {
    const day = (days: number) => new Date(Date.now() - days * 86_400_000);
    const late = await newRequest({ createdAt: day(20) });
    const close = await newRequest({ createdAt: day(12) });
    const held = await newRequest({ createdAt: day(30), refundHeldAt: day(29) });
    const closed = await newRequest({ status: "REJECTED" });

    const own = [late, close, held, closed].map(({ number }) => number);
    const ownOf = (rows: { number: number }[]) =>
      rows.map(({ number }) => number).filter((number) => own.includes(number));
    const { returns: rows } = await listAdminReturns({ tab: "open", page: 1 });
    // The tile shows the beginning of the same list.
    const tile = (await getDashboard()).openReturns;
    expect(tile.rows.map(({ number }) => number)).toEqual(
      rows.slice(0, 5).map(({ number }) => number),
    );
    expect(tile.total).toBeGreaterThanOrEqual(3);
    expect(ownOf(rows)).toEqual([late.number, close.number, held.number]);
    expect(rows.find(({ number }) => number === late.number)!.deadline).toMatchObject({
      urgency: "overdue",
    });
    expect(rows.find(({ number }) => number === close.number)!.deadline).toMatchObject({
      urgency: "close",
    });
    const list = await listAdminReturns({ tab: "closed", page: 1 });
    expect(ownOf(list.returns)).toEqual([closed.number]);
    expect(list.returns.every(({ customerName }) => !customerName.includes("Wiśniewski"))).toBe(
      true,
    );
  });
});

describe("anonymization", () => {
  it("removes the letter and stops the e-mails", async () => {
    const { order, returnId } = await newRequest({ reason: "Prywatny opis" });
    await decideOnReturn({ returnId, accept: true, message: letter });
    await db.$transaction((tx) => anonymizeOrder(tx, order, new Date()));
    await expect(state(returnId)).resolves.toMatchObject({ reason: null, decisionMessage: null });
    mails = [];
    await expect(refundOrder(refundFor(order.id, returnId))).resolves.toMatchObject({ ok: true });
    expect(mails).toEqual([]);
  });
});
