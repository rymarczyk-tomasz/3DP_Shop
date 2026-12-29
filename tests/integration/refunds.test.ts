import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
}));

import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { POST as webhookPost } from "@/app/api/webhooks/payments/[provider]/route";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { getDashboard } from "@/lib/admin/dashboard";
import * as audit from "@/lib/admin/audit";
import { shipManually, shipWithBroker, startProgress } from "@/lib/admin/order-change-actions";
import { getAdminOrder } from "@/lib/admin/order-details";
import { refundOrder, resolveRefund, retryRefund } from "@/lib/admin/refund-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { deliver } from "@/lib/notifications/orders";
import { signMockJson } from "@/lib/integrations/mock/signature";
import { createRefund, type CreateRefundInput } from "@/lib/orders/create-refund";
import { sumGrosze } from "@/lib/money";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { refundNotification, settleRefund } from "@/lib/orders/settle-refund";
import { refundLeaseMs, retryRefunds, submitRefund } from "@/lib/orders/submit-refund";
import * as registry from "@/lib/payments/registry";
import type { PaymentProvider, RefundInput, RefundResult } from "@/lib/payments/types";
import { retryDelayMs } from "@/lib/retry-delay";
import { addDays, warsawDayKey } from "@/lib/warsaw-day";
import { computeParcel } from "@/lib/shipping/parcel";
import { getShippingProvider } from "@/lib/shipping/registry";
import { shipOrder } from "@/lib/shipping/ship-order";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

const domain = "refunds.example.com";
const emailHmac = "refunds-test";
const secret = process.env.MOCK_PAYMENT_SECRET!;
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
  request.headers = requestHeaders({ ip: "203.0.113.90", cookie });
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

const newOrder = (data?: Partial<Prisma.OrderUncheckedCreateInput>) =>
  createPaidOrder({ emailHmac, domain }, data);
const transferOrder = (data?: Partial<Prisma.OrderUncheckedCreateInput>) =>
  newOrder({
    paymentMethod: PaymentMethod.BANK_TRANSFER,
    payments: {
      create: {
        method: "BANK_TRANSFER",
        provider: "manual",
        amountGross: 16_500,
        status: "SUCCEEDED",
      },
    },
    ...data,
  });
const muteErrors = () => vi.spyOn(console, "error").mockImplementation(() => undefined);

// The mock operator with another answer to a refund.
function operator(refund: (input: RefundInput) => Promise<RefundResult>) {
  const original = registry.getPaymentProviderById("mock")!;
  const spy = vi.fn(refund);
  const provider: PaymentProvider = { ...original, refund: spy };
  vi.spyOn(registry, "getPaymentProviderById").mockImplementation((id) =>
    id === "mock" ? provider : null,
  );
  return spy;
}
const accepts = async ({ refundId }: RefundInput): Promise<RefundResult> => ({
  externalRefundId: refundId,
  status: "pending",
});
const refuses = async ({ refundId }: RefundInput): Promise<RefundResult> => ({
  externalRefundId: refundId,
  status: "failed",
});
const timesOut = async (): Promise<RefundResult> => {
  throw new Error("timeout");
};

type Pieces = { holder?: number; stand?: number };
const holderAmounts = [0, 3333, 6667, 10_000, 13_333];
const input = (
  orderId: string,
  { holder = 0, stand = 0 }: Pieces,
  {
    shipping = false,
    seen = 0,
    amount,
  }: { shipping?: boolean; seen?: number; amount?: number } = {},
): CreateRefundInput => ({
  orderId,
  what: {
    kind: "order",
    selections: [
      { orderItemId: `${orderId}-holder`, quantity: holder },
      { orderItemId: `${orderId}-stand`, quantity: stand },
    ].filter(({ quantity }) => quantity > 0),
    includeShipping: shipping,
  },
  seenRefundCount: seen,
  // What the form shows while nothing is refunded yet.
  seenAmountGross: amount ?? holderAmounts[holder]! + stand * 5000 + (shipping ? 1500 : 0),
});
const everything = (orderId: string) => input(orderId, { holder: 3, stand: 1 }, { shipping: true });
const actor = () => ({
  actorLabel: `admin:${admin.userId}`,
  audit: { actorId: admin.userId, ip: null },
});
const state = (id: string) =>
  db.order.findUniqueOrThrow({
    where: { id },
    include: {
      payments: true,
      refunds: { orderBy: { createdAt: "asc" } },
      events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      notifications: true,
    },
  });
const eventTypes = async (id: string) => (await state(id)).events.map(({ type }) => type);

function webhook(
  refundId: string,
  status: "succeeded" | "failed",
  eventId = `${refundId}:${status}`,
) {
  const { body, headers } = signMockJson(
    { kind: "refund", eventId, externalRefundId: refundId, status },
    secret,
  );
  return webhookPost(new Request("http://x/", { method: "POST", body, headers }), {
    params: Promise.resolve({ provider: "mock" }),
  });
}

describe("access", () => {
  it("refuses everyone but an admin and a refund of another order", async () => {
    const order = await newOrder();
    const other = await newOrder();
    operator(accepts);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    for (const cookie of [undefined, customer.cookie]) {
      actAs(cookie);
      for (const answer of [
        await refundOrder(everything(other.id)),
        await retryRefund({ orderId: order.id, refundId, seenHeldAt: null }),
        await resolveRefund({ orderId: order.id, refundId, outcome: "succeeded" }),
      ]) {
        expect(answer).toEqual({ ok: false, error: "unauthorized" });
      }
    }
    actAs(admin.cookie);
    await expect(
      resolveRefund({ orderId: other.id, refundId, outcome: "succeeded" }),
    ).resolves.toEqual({ ok: false, error: "not_found" });
    expect((await state(other.id)).refunds).toEqual([]);
  });
});

describe("a refund through the operator", () => {
  it("returns the whole order: payment, order, history, audit and one e-mail", async () => {
    const order = await newOrder({ status: OrderStatus.DELIVERED });
    await expect(refundOrder(everything(order.id))).resolves.toEqual({
      ok: true,
      data: { outcome: "succeeded" },
    });

    const after = await state(order.id);
    expect(after.status).toBe("REFUNDED");
    expect(after.payments[0]!.status).toBe("REFUNDED");
    expect(after.refunds).toMatchObject([
      { status: "SUCCEEDED", amountGross: 16_500, shippingGross: 1500, attempts: 1 },
    ]);
    expect(after.refunds[0]!.settledAt).not.toBeNull();
    expect(after.events.map(({ type }) => type)).toEqual([
      "REFUND_CREATED",
      "REFUND_SUCCEEDED",
      "STATUS_REFUNDED",
    ]);
    const audits = await db.auditLog.findMany({ where: { entityId: order.id } });
    expect(audits.map(({ action }) => action).sort()).toEqual([
      "order.refund_create",
      "order.refund_settle",
    ]);
    expect(mails).toMatchObject([
      { to: order.email, subject: `Zamówienie ${order.number} zwrócone – 3DP` },
    ]);
    expect(mails[0]!.text).toContain("165,00");
  });

  it("adds partial refunds up to exactly what was paid, and closes the order with the last", async () => {
    const order = await newOrder();
    const amounts: number[] = [];
    let seen = 0;
    for (const [pieces, shipping, amount] of [
      [{ holder: 1 }, false, 3333],
      [{ holder: 1, stand: 1 }, false, 8333],
      [{ holder: 1 }, true, 4834],
    ] as const) {
      await createRefund(input(order.id, pieces, { shipping, seen, amount }), actor());
      const after = await state(order.id);
      amounts.push(after.refunds.at(-1)!.amountGross);
      seen += 1;
      const last = amounts.length === 3;
      expect(after.payments[0]!.status).toBe(last ? "REFUNDED" : "PARTIALLY_REFUNDED");
      expect(after.status).toBe(last ? "REFUNDED" : "PAID");
    }
    expect(amounts).toEqual([3333, 8333, 4834]);
    expect(sumGrosze(amounts)).toBe(16_500);
    expect(mails.map(({ subject }) => subject)).toEqual([
      `Zwrot pieniędzy do zamówienia ${order.number} – 3DP`,
      `Zwrot pieniędzy do zamówienia ${order.number} – 3DP`,
      `Zamówienie ${order.number} zwrócone – 3DP`,
    ]);
  });

  it("saves the refund before the call and holds no transaction during it", async () => {
    const order = await newOrder();
    operator(async (call) => {
      const saved = await db.refund.findUniqueOrThrow({ where: { id: call.refundId } });
      expect(saved).toMatchObject({ status: "PENDING", amountGross: call.amountGross });
      // Would wait forever on a lock kept by the caller.
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM "Order" WHERE "id" = ${order.id} FOR UPDATE NOWAIT`;
        await tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "orderId" = ${order.id} FOR UPDATE NOWAIT`;
      });
      return accepts(call);
    });
    await expect(createRefund(input(order.id, { stand: 1 }), actor())).resolves.toMatchObject({
      outcome: "pending",
    });
    const after = await state(order.id);
    expect(after.payments[0]!.status).toBe("SUCCEEDED");
    expect(after.refunds[0]!.externalId).toBe(after.refunds[0]!.id);
    expect(mails).toEqual([]);
  });

  it("saves nothing when the audit row cannot be written", async () => {
    const order = await newOrder();
    const refund = operator(accepts);
    muteErrors();
    vi.spyOn(audit, "recordAudit").mockRejectedValue(new Error("no audit"));
    await expect(refundOrder(everything(order.id))).resolves.toEqual({
      ok: false,
      error: "server_error",
    });
    expect(refund).not.toHaveBeenCalled();
    await expect(state(order.id)).resolves.toMatchObject({ refunds: [], events: [] });
  });

  it("frees the money when the operator refuses at once", async () => {
    const order = await newOrder();
    operator(refuses);
    await expect(refundOrder(everything(order.id))).resolves.toEqual({
      ok: false,
      error: "refund_rejected",
    });
    expect(await state(order.id)).toMatchObject({
      status: "PAID",
      payments: [{ status: "SUCCEEDED" }],
      refunds: [{ status: "FAILED" }],
      notifications: [],
    });
    operator(accepts);
    await expect(
      refundOrder({ ...everything(order.id), seenRefundCount: 1 }),
    ).resolves.toMatchObject({ ok: true });
  });

  it("refuses what the order does not allow", async () => {
    const unpaid = await newOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      payments: { create: { method: "ONLINE", provider: "mock", amountGross: 16_500 } },
    });
    await expect(refundOrder(everything(unpaid.id))).resolves.toMatchObject({
      error: "status_changed",
    });
    const order = await newOrder();
    for (const [bad, error] of [
      [input(order.id, { holder: 4 }), "refund_invalid"],
      [input(order.id, {}), "refund_invalid"],
      [{ ...everything(order.id), seenRefundCount: 1 }, "refund_changed"],
      // The button showed another amount than the server counts.
      [{ ...everything(order.id), seenAmountGross: 16_499 }, "refund_changed"],
      [
        {
          ...everything(order.id),
          what: { kind: "overpayment", paymentId: order.payments[0]!.id },
        },
        "status_changed",
      ],
      [everything("missing"), "not_found"],
    ] as const) {
      await expect(refundOrder(bad)).resolves.toEqual({ ok: false, error });
    }
    // The amount comes from the order, so a payment that is too small still limits it.
    const short = await newOrder({
      payments: {
        create: {
          method: "ONLINE",
          provider: "mock",
          externalId: `mock_short_${Date.now()}`,
          amountGross: 10_000,
          status: "SUCCEEDED",
        },
      },
    });
    await expect(refundOrder(everything(short.id))).resolves.toMatchObject({
      error: "refund_exceeds_payment",
    });
    expect((await state(short.id)).refunds).toEqual([]);
  });
});

describe("parallel refunds", () => {
  it("lets one of two identical requests through", async () => {
    const order = await newOrder();
    const refund = operator(accepts);
    const answers = await Promise.all([
      refundOrder(input(order.id, { holder: 1 })),
      refundOrder(input(order.id, { holder: 1 })),
    ]);
    expect(answers).toContainEqual({ ok: true, data: { outcome: "pending" } });
    expect(answers).toContainEqual({ ok: false, error: "refund_changed" });
    expect(refund).toHaveBeenCalledTimes(1);
  });

  it("refuses a repeated request even after a failure freed the same money", async () => {
    const order = await newOrder();
    operator(accepts);
    const first = await createRefund(input(order.id, { holder: 1 }), actor());
    const repeated = input(order.id, { holder: 1 }, { seen: 1 });
    await createRefund(repeated, actor());
    await webhook(first.refundId, "failed");
    await expect(refundOrder(repeated)).resolves.toEqual({ ok: false, error: "refund_changed" });
    expect((await state(order.id)).refunds).toHaveLength(2);
  });

  it("makes every refund wait for the lock on the payment", async () => {
    const order = await newOrder();
    operator(accepts);
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    const holder = db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "orderId" = ${order.id} FOR UPDATE`;
      locked();
      await released;
    });
    await isLocked;
    let done = false;
    const refund = createRefund(input(order.id, { stand: 1 }), actor()).finally(
      () => (done = true),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(done).toBe(false);
    release();
    await holder;
    await refund;
    expect((await state(order.id)).refunds).toHaveLength(1);
  });

  it("never gives back more than the payment, whatever arrives together", async () => {
    const order = await newOrder();
    operator(accepts);
    // Each request claims to have seen the refunds of the ones before it.
    const requests = [0, 1, 2, 3, 4].flatMap((seen) => [
      input(order.id, { holder: 1 }, { seen }),
      input(order.id, { stand: 1 }, { seen }),
      input(order.id, { holder: 3, stand: 1 }, { seen, shipping: true }),
    ]);
    await Promise.allSettled(requests.map((data) => createRefund(data, actor())));
    const { refunds } = await state(order.id);
    expect(refunds.length).toBeGreaterThan(0);
    const total = refunds.reduce((sum, { amountGross }) => sum + amountGross, 0);
    expect(total).toBeLessThanOrEqual(16_500);
  });
});

describe("an operator without a clear answer", () => {
  it("keeps the refund and repeats it with the same id until it is accepted", async () => {
    const order = await newOrder();
    muteErrors();
    const calls = operator(timesOut);
    await expect(refundOrder(everything(order.id))).resolves.toEqual({
      ok: true,
      data: { outcome: "not_sent" },
    });
    const [refund] = (await state(order.id)).refunds;
    expect(refund).toMatchObject({ status: "PENDING", externalId: null, leaseUntil: null });
    // Its money is taken, so a second refund is impossible.
    await expect(
      refundOrder({ ...everything(order.id), seenRefundCount: 1 }),
    ).resolves.toMatchObject({ error: "refund_invalid" });

    // Too early for the job.
    calls.mockImplementation(accepts);
    await retryRefunds();
    expect(calls).toHaveBeenCalledTimes(1);
    await db.refund.update({
      where: { id: refund!.id },
      data: { lastAttemptAt: new Date(Date.now() - 3 * 60 * 1000) },
    });
    const answer = await cronPost(
      new Request("http://x/", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
      { params: Promise.resolve({ job: "retry-post-payment" }) },
    );
    expect(((await answer.json()) as { refundsSent: number }).refundsSent).toBeGreaterThan(0);
    expect(calls.mock.calls.map(([call]) => call.refundId)).toEqual([refund!.id, refund!.id]);

    await expect(webhook(refund!.id, "succeeded")).resolves.toMatchObject({ status: 200 });
    expect(await state(order.id)).toMatchObject({
      status: "REFUNDED",
      refunds: [{ status: "SUCCEEDED", attempts: 2 }],
    });
  });

  it("picks up a refund whose process stopped before the call", async () => {
    const order = await newOrder();
    const calls = operator(accepts);
    const { id } = await db.refund.create({
      data: {
        orderId: order.id,
        paymentId: order.payments[0]!.id,
        amountGross: 5000,
        items: [{ orderItemId: `${order.id}-stand`, quantity: 1, amountGross: 5000 }],
        createdAt: new Date(Date.now() - 5 * 60 * 1000),
      },
    });
    await retryRefunds();
    expect(calls).toHaveBeenCalledWith(
      expect.objectContaining({ refundId: id, amountGross: 5000 }),
    );
  });

  it("makes one call at a time and takes over from a process that stopped", async () => {
    const order = await newOrder();
    muteErrors();
    const calls = operator(timesOut);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    calls.mockClear();
    calls.mockImplementation(async (call) => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return accepts(call);
    });
    const results = await Promise.all([1, 2, 3].map(() => submitRefund(refundId, actor())));
    expect(results.sort()).toEqual(["pending", "skipped", "skipped"]);
    expect(calls).toHaveBeenCalledTimes(1);

    await db.refund.update({
      where: { id: refundId },
      data: { externalId: null, leaseUntil: new Date(Date.now() + refundLeaseMs) },
    });
    await expect(submitRefund(refundId, actor())).resolves.toBe("skipped");
    await db.refund.update({ where: { id: refundId }, data: { leaseUntil: new Date(0) } });
    await expect(submitRefund(refundId, actor())).resolves.toBe("pending");
  });

  it("does not believe a refusal that follows a call without an answer", async () => {
    const order = await newOrder();
    muteErrors();
    const calls = operator(timesOut);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    calls.mockImplementation(refuses);
    await expect(retryRefund({ orderId: order.id, refundId, seenHeldAt: null })).resolves.toEqual({
      ok: true,
      data: { outcome: "pending" },
    });
    expect((await state(order.id)).refunds).toMatchObject([
      { status: "PENDING", externalId: refundId },
    ]);
    expect(mails).toMatchObject([{ to: "admin-notify@example.com" }]);
    expect(mails[0]!.text).toMatch(/nie wiadomo/i);

    // The admin looked into the operator's panel.
    await expect(
      resolveRefund({ orderId: order.id, refundId, outcome: "failed" }),
    ).resolves.toEqual({ ok: true, data: null });
    await expect(
      resolveRefund({ orderId: order.id, refundId, outcome: "succeeded" }),
    ).resolves.toEqual({ ok: false, error: "refund_settled" });
    expect((await state(order.id)).refunds).toMatchObject([{ status: "FAILED" }]);
  });

  it("does not let the admin settle a refund while the operator is asked", async () => {
    const order = await newOrder();
    muteErrors();
    operator(timesOut);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    await db.refund.update({
      where: { id: refundId },
      data: { leaseUntil: new Date(Date.now() + refundLeaseMs) },
    });
    await expect(
      resolveRefund({ orderId: order.id, refundId, outcome: "failed" }),
    ).resolves.toEqual({ ok: false, error: "refund_in_progress" });
  });

  it("records no failure while the operator may still show the refund", async () => {
    const order = await newOrder();
    muteErrors();
    operator(timesOut);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    const fail = () => resolveRefund({ orderId: order.id, refundId, outcome: "failed" });
    await expect(fail()).resolves.toEqual({ ok: false, error: "refund_unanswered" });
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    await db.refund.update({ where: { id: refundId }, data: { createdAt: hoursAgo(25) } });
    // The last call was a moment ago.
    await expect(fail()).resolves.toEqual({ ok: false, error: "refund_unanswered" });
    expect((await getAdminOrder(order.number))!.refunds.refunds[0]!.canFail).toBe(false);
    await db.refund.update({ where: { id: refundId }, data: { lastAttemptAt: hoursAgo(2) } });
    expect((await getAdminOrder(order.number))!.refunds.refunds[0]!.canFail).toBe(true);
    await expect(fail()).resolves.toEqual({ ok: true, data: null });
  });

  it("leaves the newer call alone when an expired one comes back", async () => {
    for (const late of [timesOut, refuses, accepts]) {
      const order = await newOrder();
      muteErrors();
      operator(async (call) => {
        // The lease ran out during this call and another one has begun.
        await db.refund.update({
          where: { id: call.refundId },
          data: { attempts: 2, leaseUntil: new Date(Date.now() + refundLeaseMs) },
        });
        return late(call);
      });
      const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
      const refund = await db.refund.findUniqueOrThrow({ where: { id: refundId } });
      // A refusal cannot be trusted either: the newer call may be the accepted one.
      expect(refund).toMatchObject({ status: "PENDING", externalId: null });
      expect(refund.leaseUntil).not.toBeNull();
    }
  });

  it("writes to the owner once after several calls without an answer", async () => {
    const order = await newOrder();
    muteErrors();
    operator(timesOut);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    for (let attempt = 2; attempt <= 6; attempt += 1) await submitRefund(refundId, actor());
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "admin-notify@example.com" });
  });
});

describe("retryDelayMs", () => {
  it("doubles with every attempt, up to six hours", () => {
    const minutes = (attempts: number) => retryDelayMs(attempts) / 60_000;
    expect([1, 2, 5].map(minutes)).toEqual([2, 4, 32]);
    expect(minutes(9)).toBe(360);
    expect(minutes(500)).toBe(360);
  });
});

describe("refund notifications", () => {
  async function pendingRefund(data?: Partial<Prisma.OrderUncheckedCreateInput>) {
    const order = await newOrder(data);
    operator(accepts);
    const { refundId } = await createRefund(everything(order.id), actor());
    return { order, refundId };
  }

  it("settles once, however many copies come at the same time", async () => {
    const { order, refundId } = await pendingRefund();
    const answers = await Promise.all([1, 2, 3, 4].map(() => webhook(refundId, "succeeded")));
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
    // The same news under another event id.
    await webhook(refundId, "succeeded", `${refundId}:again`);
    const types = await eventTypes(order.id);
    expect(types.filter((type) => type === "REFUND_SUCCEEDED")).toHaveLength(1);
    expect(types.filter((type) => type === "STATUS_REFUNDED")).toHaveLength(1);
    expect(mails).toHaveLength(1);
  });

  it("ignores a late failure of a refund that went out", async () => {
    const { order, refundId } = await pendingRefund();
    await webhook(refundId, "succeeded");
    await expect(webhook(refundId, "failed")).resolves.toMatchObject({ status: 200 });
    expect(await state(order.id)).toMatchObject({
      status: "REFUNDED",
      refunds: [{ status: "SUCCEEDED" }],
    });
  });

  it("records money that went out after a failure and tells the owner", async () => {
    const { order, refundId } = await pendingRefund();
    await webhook(refundId, "failed");
    expect(await state(order.id)).toMatchObject({
      status: "PAID",
      payments: [{ status: "SUCCEEDED" }],
      refunds: [{ status: "FAILED" }],
    });
    expect(mails).toMatchObject([{ to: "admin-notify@example.com" }]);

    // The owner has already ordered another one, which the operator still holds.
    const second = await createRefund({ ...everything(order.id), seenRefundCount: 1 }, actor());
    await webhook(refundId, "succeeded");
    const after = await state(order.id);
    expect(after).toMatchObject({ status: "REFUNDED", payments: [{ status: "REFUNDED" }] });
    expect(mails.map(({ to }) => to)).toEqual([
      "admin-notify@example.com",
      order.email,
      "admin-notify@example.com",
    ]);
    await webhook(second.refundId, "failed");
    expect(await state(order.id)).toMatchObject({
      status: "REFUNDED",
      payments: [{ status: "REFUNDED" }],
      refunds: [{ status: "SUCCEEDED" }, { status: "FAILED" }],
    });
  });

  describe("when the first refund goes out after all", () => {
    const refundOf = async (orderId: string, id: string) =>
      (await state(orderId)).refunds.find((refund) => refund.id === id)!;
    const shown = async (number: number, id: string) =>
      (await getAdminOrder(number))!.refunds.refunds.find((refund) => refund.id === id)!;
    const adminMails = () => mails.filter(({ to }) => to === "admin-notify@example.com");
    const holder = (orderId: string, seen = 0) => input(orderId, { holder: 1 }, { seen });

    // A failed, so its replacement B may be ordered.
    async function failedRefund() {
      const order = await newOrder();
      const calls = operator(accepts);
      const { refundId } = await createRefund(holder(order.id), actor());
      await webhook(refundId, "failed");
      mails = [];
      muteErrors();
      return { order, calls, first: refundId };
    }
    async function heldReplacement() {
      const { order, calls, first } = await failedRefund();
      calls.mockImplementation(timesOut);
      const { refundId } = await createRefund(holder(order.id, 1), actor());
      const stale = await shown(order.number, refundId);
      await webhook(first, "succeeded");
      calls.mockClear();
      calls.mockImplementation(accepts);
      return { order, calls, refundId, stale };
    }

    it("holds the waiting replacement: no job sends it, and the owner hears once", async () => {
      const { order, calls, refundId } = await heldReplacement();
      await db.refund.update({
        where: { id: refundId },
        data: { lastAttemptAt: new Date(Date.now() - 60 * 60 * 1000) },
      });
      await retryRefunds();
      await retryRefunds();
      expect(calls).not.toHaveBeenCalled();
      // It was sent once without an answer, so it may be a second payout already.
      expect(await shown(order.number, refundId)).toMatchObject({
        waiting: "held",
        conflict: true,
      });
      expect(adminMails()).toHaveLength(1);
      expect(adminMails()[0]!.text).toContain("Możliwy podwójny zwrot");
    });

    it("refuses a retry from a page that does not show the hold yet", async () => {
      const { order, calls, refundId, stale } = await heldReplacement();
      expect(stale).toMatchObject({ waiting: "queued", heldAt: null });
      const retry = (seenHeldAt: Date | null) =>
        retryRefund({ orderId: order.id, refundId, seenHeldAt });
      await expect(retry(stale.heldAt)).resolves.toEqual({ ok: false, error: "refund_held" });
      await expect(retry(new Date(0))).resolves.toEqual({ ok: false, error: "refund_held" });
      expect(calls).not.toHaveBeenCalled();

      // The admin has seen the hold and confirms, twice at once.
      const { heldAt } = await shown(order.number, refundId);
      const answers = await Promise.all([retry(heldAt), retry(heldAt)]);
      expect(answers).toContainEqual({ ok: true, data: { outcome: "pending" } });
      expect(calls).toHaveBeenCalledTimes(1);
      expect((await refundOf(order.id, refundId)).heldAt).toBeNull();
      await expect(
        db.auditLog.count({
          where: { entityId: order.id, action: "order.refund_hold_override" },
        }),
      ).resolves.toBe(1);
    });

    it("refuses a confirmation of a hold that somebody else has already lifted", async () => {
      const { order, calls, refundId } = await heldReplacement();
      const { heldAt } = await shown(order.number, refundId);
      calls.mockImplementation(timesOut);
      const retry = () => retryRefund({ orderId: order.id, refundId, seenHeldAt: heldAt });
      await expect(retry()).resolves.toMatchObject({ ok: true });
      await expect(retry()).resolves.toEqual({ ok: false, error: "refund_changed" });
      expect(calls).toHaveBeenCalledTimes(1);
    });

    it("takes back a confirmation when yet another refund goes out after all", async () => {
      const order = await newOrder();
      const calls = operator(accepts);
      const a = await createRefund(holder(order.id), actor());
      const b = await createRefund(input(order.id, { stand: 1 }, { seen: 1 }), actor());
      await webhook(a.refundId, "failed");
      await webhook(b.refundId, "failed");
      muteErrors();
      calls.mockImplementation(timesOut);
      const { refundId } = await createRefund(holder(order.id, 2), actor());
      mails = [];
      await webhook(a.refundId, "succeeded");
      const { heldAt } = await shown(order.number, refundId);
      await webhook(b.refundId, "succeeded");
      calls.mockClear();
      await expect(
        retryRefund({ orderId: order.id, refundId, seenHeldAt: heldAt }),
      ).resolves.toEqual({ ok: false, error: "refund_held" });
      expect(calls).not.toHaveBeenCalled();
      // One e-mail about the waiting refund, one about the second surprise.
      expect(adminMails()).toHaveLength(2);
    });

    it("does not count a stopped retry as an attempt", async () => {
      const { order, calls, first } = await failedRefund();
      calls.mockImplementation(timesOut);
      const { refundId } = await createRefund(holder(order.id, 1), actor());
      const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
      const lastAttemptAt = hoursAgo(2);
      await db.refund.update({
        where: { id: refundId },
        data: { createdAt: hoursAgo(25), lastAttemptAt },
      });
      calls.mockClear();
      const update = db.refund.updateMany.bind(db.refund);
      vi.spyOn(db.refund, "updateMany").mockImplementationOnce(((args: never) =>
        webhook(first, "succeeded").then(() => update(args))) as never);
      await expect(submitRefund(refundId, actor())).resolves.toBe("held");
      expect(calls).not.toHaveBeenCalled();
      expect(await refundOf(order.id, refundId)).toMatchObject({ attempts: 1, lastAttemptAt });
      expect((await shown(order.number, refundId)).canFail).toBe(true);
    });

    it("sends nothing when the news comes between the claim and the call", async () => {
      const { order, calls, first } = await failedRefund();
      calls.mockClear();
      // The first update outside a transaction is the last check before the call.
      const update = db.refund.updateMany.bind(db.refund);
      vi.spyOn(db.refund, "updateMany").mockImplementationOnce(((args: never) =>
        webhook(first, "succeeded").then(() => update(args))) as never);
      const { refundId, outcome } = await createRefund(holder(order.id, 1), actor());
      expect(outcome).toBe("held");
      expect(calls).not.toHaveBeenCalled();
      expect(await refundOf(order.id, refundId)).toMatchObject({
        status: "PENDING",
        attempts: 0,
        lastAttemptAt: null,
        leaseUntil: null,
      });
      // Certainly not sent, so the admin may drop it at once.
      expect(await shown(order.number, refundId)).toMatchObject({
        waiting: "held",
        conflict: false,
        canFail: true,
      });
      expect(adminMails()).toHaveLength(1);
      await expect(
        resolveRefund({ orderId: order.id, refundId, outcome: "failed" }),
      ).resolves.toMatchObject({ ok: true });
    });

    it("marks a replacement that is at the operator at that moment", async () => {
      for (const [answer, waiting, expected] of [
        [accepts, "operator", "pending"],
        [timesOut, "held", "conflict"],
      ] as const) {
        const { order, calls, first } = await failedRefund();
        calls.mockImplementation(async (call) => {
          await webhook(first, "succeeded");
          return answer(call);
        });
        const { refundId, outcome } = await createRefund(holder(order.id, 1), actor());
        // Never "not_sent", which promises that the shop will repeat the call.
        expect(outcome).toBe(expected);
        expect(await shown(order.number, refundId)).toMatchObject({ waiting, conflict: true });
        expect(adminMails()).toHaveLength(1);

        calls.mockClear();
        await db.refund.update({
          where: { id: refundId },
          data: { lastAttemptAt: new Date(Date.now() - 60 * 60 * 1000) },
        });
        await retryRefunds();
        expect(calls).not.toHaveBeenCalled();
        // Both went out: the warning stays on the order.
        await webhook(refundId, "succeeded");
        expect(await shown(order.number, refundId)).toMatchObject({
          status: "SUCCEEDED",
          conflict: true,
        });
      }
    });

    it("marks a replacement the operator has already accepted", async () => {
      const { order, first } = await failedRefund();
      const { refundId } = await createRefund(holder(order.id, 1), actor());
      expect((await shown(order.number, refundId)).conflict).toBe(false);
      await webhook(first, "succeeded");
      expect((await shown(order.number, refundId)).conflict).toBe(true);
      expect(adminMails()).toHaveLength(1);
    });

    it("never sends a replacement the payment has no money for", async () => {
      const order = await newOrder();
      const calls = operator(accepts);
      const first = await createRefund(everything(order.id), actor());
      await webhook(first.refundId, "failed");
      muteErrors();
      calls.mockImplementation(timesOut);
      const { refundId } = await createRefund(
        { ...everything(order.id), seenRefundCount: 1 },
        actor(),
      );
      await webhook(first.refundId, "succeeded");
      calls.mockClear();
      const { heldAt } = await shown(order.number, refundId);
      await expect(
        retryRefund({ orderId: order.id, refundId, seenHeldAt: heldAt }),
      ).resolves.toEqual({ ok: false, error: "refund_exceeds_payment" });
      expect(calls).not.toHaveBeenCalled();
    });
  });

  it("is believed even before the operator's answer is saved", async () => {
    const order = await newOrder();
    operator(async (call) => {
      await webhook(call.refundId, "succeeded");
      return accepts(call);
    });
    await createRefund(everything(order.id), actor());
    expect(await state(order.id)).toMatchObject({
      status: "REFUNDED",
      refunds: [{ status: "SUCCEEDED", leaseUntil: null }],
    });
    expect(mails).toHaveLength(1);
  });

  it("asks the operator to come back about an unknown refund and rejects a bad signature", async () => {
    await expect(webhook("missing", "succeeded")).resolves.toMatchObject({ status: 409 });
    const { refundId } = await pendingRefund();
    const { body, headers } = signMockJson(
      { kind: "refund", eventId: "x", externalRefundId: refundId, status: "succeeded" },
      "another-secret",
    );
    const answer = await webhookPost(new Request("http://x/", { method: "POST", body, headers }), {
      params: Promise.resolve({ provider: "mock" }),
    });
    expect(answer.status).toBe(400);
    await expect(db.refund.findUnique({ where: { id: refundId } })).resolves.toMatchObject({
      status: "PENDING",
    });
  });

  it("keeps a refunded payment refunded when the payment notification comes again", async () => {
    const { order, refundId } = await pendingRefund();
    const paidAgain = () =>
      markOrderPaid({
        payment: { paymentId: order.payments[0]!.id },
        amountGross: 16_500,
        currency: "PLN",
        actorLabel: "webhook:mock",
      });
    const [settled] = await Promise.all([
      settleRefund({ refund: { refundId }, outcome: "succeeded", actorLabel: "webhook:mock" }),
      paidAgain(),
    ]);
    expect(settled).toBe("succeeded");
    await expect(paidAgain()).resolves.toBe("already_paid");
    expect(await state(order.id)).toMatchObject({
      status: "REFUNDED",
      payments: [{ status: "REFUNDED" }],
    });
    expect(await eventTypes(order.id)).not.toContain("DUPLICATE_PAYMENT");
  });
});

describe("a bank transfer", () => {
  const today = warsawDayKey(new Date());

  it("is recorded as done, with the day and the title of the transfer", async () => {
    const order = await transferOrder({
      status: OrderStatus.DELIVERED,
      createdAt: new Date(Date.now() - 10 * 86_400_000),
    });
    const day = addDays(today, -2);
    await expect(
      refundOrder({ ...everything(order.id), transfer: { day, reference: " Zwrot Kowalski " } }),
    ).resolves.toEqual({ ok: true, data: { outcome: "succeeded" } });
    const after = await state(order.id);
    expect(after).toMatchObject({
      status: "REFUNDED",
      payments: [{ status: "REFUNDED" }],
      refunds: [{ status: "SUCCEEDED", transferReference: "Zwrot Kowalski", attempts: 0 }],
    });
    expect(warsawDayKey(after.refunds[0]!.settledAt!)).toBe(day);
    const audits = JSON.stringify(
      await db.auditLog.findMany({ where: { entityId: order.id }, select: { after: true } }),
    );
    expect(audits).toContain(day);
    expect(audits).not.toContain("Kowalski");
    expect(mails).toHaveLength(1);
  });

  it("keeps no title once the customer's data was removed", async () => {
    const order = await transferOrder({ anonymizedAt: new Date() });
    await refundOrder({ ...everything(order.id), transfer: { day: today, reference: "Kowalski" } });
    expect((await state(order.id)).refunds).toMatchObject([
      { status: "SUCCEEDED", transferReference: null },
    ]);
    expect(mails).toEqual([]);
  });

  it("needs a possible day, and only a transfer has one", async () => {
    const order = await transferOrder();
    for (const day of [addDays(today, 1), addDays(today, -1)]) {
      await expect(
        refundOrder({ ...everything(order.id), transfer: { day, reference: "" } }),
      ).resolves.toEqual({ ok: false, error: "transfer_date_invalid" });
    }
    await expect(
      refundOrder({ ...everything(order.id), transfer: { day: "2026-02-31", reference: "" } }),
    ).resolves.toEqual({ ok: false, error: "invalid_input" });
    await expect(refundOrder(everything(order.id))).resolves.toMatchObject({
      error: "refund_changed",
    });
    const online = await newOrder();
    await expect(
      refundOrder({ ...everything(online.id), transfer: { day: today, reference: "" } }),
    ).resolves.toMatchObject({ error: "refund_changed" });
    expect((await state(order.id)).refunds).toEqual([]);
  });
});

describe("a second payment for the same order", () => {
  it("goes back whole and leaves the order and the sales as they were", async () => {
    const order = await newOrder();
    const extra = await db.payment.create({
      data: {
        orderId: order.id,
        method: "ONLINE",
        provider: "mock",
        externalId: `mock_extra_${order.id}`,
        amountGross: 16_500,
        status: "SUCCEEDED",
      },
    });
    const view = await getAdminOrder(order.number);
    expect(view!.refunds.overpayments).toEqual([
      { paymentId: extra.id, amountGross: 16_500, byTransfer: false },
    ]);
    const before = (await getDashboard()).sales.currentGross;
    const back = {
      orderId: order.id,
      what: { kind: "overpayment", paymentId: extra.id },
      seenRefundCount: 0,
      seenAmountGross: 16_500,
    };
    await expect(refundOrder(back)).resolves.toMatchObject({ ok: true });
    await expect(refundOrder({ ...back, seenRefundCount: 1 })).resolves.toMatchObject({
      error: "status_changed",
    });
    const after = await state(order.id);
    expect(after.status).toBe("PAID");
    expect(after.payments.find(({ id }) => id === extra.id)!.status).toBe("REFUNDED");
    expect(after.payments.find(({ id }) => id !== extra.id)!.status).toBe("SUCCEEDED");
    expect((await getDashboard()).sales.currentGross).toBe(before);
    // The order itself can still be refunded in full.
    await expect(
      refundOrder({ ...everything(order.id), seenRefundCount: 1 }),
    ).resolves.toMatchObject({ ok: true });
    expect((await state(order.id)).status).toBe("REFUNDED");
  });
});

describe("payments that arrive out of order", () => {
  it("treats the later arrival as the second payment, whichever was started first", async () => {
    const order = await newOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paidAt: null,
      payments: {
        create: ["first", "second"].map((name, index) => ({
          method: PaymentMethod.ONLINE,
          provider: "mock",
          externalId: `mock_${name}_${Date.now()}`,
          amountGross: 16_500,
          createdAt: new Date(Date.now() - (2 - index) * 60_000),
        })),
      },
    });
    const [started, paid] = [...order.payments].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    for (const [payment, now] of [
      [paid!, new Date(Date.now() - 1000)],
      [started!, new Date()],
    ] as const) {
      await markOrderPaid({
        payment: { paymentId: payment.id },
        amountGross: 16_500,
        currency: "PLN",
        actorLabel: "webhook:mock",
        now,
      });
    }
    const view = await getAdminOrder(order.number);
    expect(view!.refunds.overpayments).toMatchObject([{ paymentId: started!.id }]);
  });
});

describe("e-mails sent late", () => {
  it("still call a partial refund partial after the order was closed", async () => {
    const order = await newOrder();
    vi.spyOn(mailer, "send").mockRejectedValueOnce(new Error("smtp"));
    muteErrors();
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    await createRefund(input(order.id, { holder: 3 }, { seen: 1, shipping: true }), actor());
    expect((await state(order.id)).status).toBe("REFUNDED");
    await deliver(refundNotification({ id: refundId, orderId: order.id }));
    expect(mails.map(({ subject }) => subject)).toEqual([
      `Zamówienie ${order.number} zwrócone – 3DP`,
      `Zwrot pieniędzy do zamówienia ${order.number} – 3DP`,
    ]);
  });
});

describe("refunds and shipping", () => {
  function watchedBroker() {
    const original = getShippingProvider();
    const createShipment = vi.fn(original.createShipment.bind(original));
    return { provider: { ...original, createShipment }, createShipment };
  }

  it("stops the work on an order while its full refund is on the way", async () => {
    const order = await newOrder();
    operator(accepts);
    const before = (await getDashboard()).toPrint.total;
    await createRefund(everything(order.id), actor());
    const target = { orderId: order.id };
    for (const answer of [
      await startProgress(target),
      await shipWithBroker(target),
      await shipManually({ ...target, trackingNumber: "12345678" }),
    ]) {
      expect(answer).toEqual({ ok: false, error: "status_changed" });
    }
    const view = await getAdminOrder(order.number);
    expect(view!.actions).toMatchObject({ ship: false, startProgress: false });
    expect((await getDashboard()).toPrint.total).toBe(before - 4);
  });

  it("sizes the parcel without the refunded pieces", async () => {
    const order = await newOrder();
    await createRefund(input(order.id, { holder: 2, stand: 1 }), actor());
    const { provider, createShipment } = watchedBroker();
    await shipOrder(order.id, {
      actorLabel: "admin:test",
      provider,
    });
    expect(createShipment.mock.calls[0]![0].parcel.weightGrams).toBe(
      computeParcel([{ sku: "x", quantity: 1, product: null }]).parcel.weightGrams,
    );
  });

  it("waits for the result of a partial refund, then sends what the customer keeps", async () => {
    const order = await newOrder();
    operator(accepts);
    const { refundId } = await createRefund(input(order.id, { stand: 1 }), actor());
    const target = { orderId: order.id };
    const waits = { ok: false, error: "refund_pending" };
    await expect(shipWithBroker(target)).resolves.toEqual(waits);
    await expect(shipManually({ ...target, trackingNumber: "12345678" })).resolves.toEqual(waits);
    expect((await getAdminOrder(order.number))!.actions).toMatchObject({
      ship: false,
      shipWaitsForRefund: true,
      startProgress: true,
    });

    // It fails, so the stand is the customer's again and has to be in the parcel.
    await webhook(refundId, "failed");
    const { provider, createShipment } = watchedBroker();
    await shipOrder(order.id, { actorLabel: "admin:test", provider });
    expect(createShipment.mock.calls[0]![0].parcel.weightGrams).toBe(
      computeParcel([{ sku: "x", quantity: 4, product: null }]).parcel.weightGrams,
    );
  });

  it("does not wait for a refund of the delivery alone", async () => {
    const order = await newOrder();
    operator(accepts);
    await createRefund(input(order.id, {}, { shipping: true }), actor());
    await expect(shipWithBroker({ orderId: order.id })).resolves.toMatchObject({ ok: true });
  });

  it("stops at the lease when a refund is ordered after the parcel was counted", async () => {
    const order = await newOrder();
    operator(accepts);
    const { provider, createShipment } = watchedBroker();
    const listMethods = async () => {
      await createRefund(input(order.id, { stand: 1 }), actor());
      return provider.listMethods();
    };
    await expect(
      shipOrder(order.id, { provider: { ...provider, listMethods } }),
    ).rejects.toMatchObject({ reason: "refund_pending" });
    expect(createShipment).not.toHaveBeenCalled();
  });

  it("keeps a parcel bought with every piece when a refund is ordered meanwhile", async () => {
    const order = await newOrder();
    operator(accepts);
    const { provider, createShipment } = watchedBroker();
    const buy = createShipment.getMockImplementation()!;
    createShipment.mockImplementation(async (parcel) => {
      await createRefund(input(order.id, { stand: 1 }), actor());
      return buy(parcel);
    });
    await expect(shipOrder(order.id, { provider })).resolves.toMatchObject({ kind: "shipped" });
    expect((await state(order.id)).status).toBe("SHIPPED");
  });

  it("waits with a full refund while the broker is asked for the parcel", async () => {
    const order = await newOrder({ shippingLeaseUntil: new Date(Date.now() + 60_000) });
    operator(accepts);
    await expect(refundOrder(everything(order.id))).resolves.toEqual({
      ok: false,
      error: "refund_while_shipping",
    });
    await expect(refundOrder(input(order.id, { holder: 1 }))).resolves.toMatchObject({ ok: true });
  });
});
