import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { afterAll, beforeAll, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";

const request = vi.hoisted(() => ({ headers: new Headers() }));

// Server Actions read the request through next/headers, which only exists inside Next.js. The
// session itself is real: every test signs in and sends its cookie.
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { AdminActionError, adminWriteRule, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { countPaidOrders, getDashboard } from "@/lib/admin/dashboard";
import { auth } from "@/lib/auth";
import * as passwordCheck from "@/lib/auth/password-check";
import { grantAdminRole } from "@/lib/auth/roles";
import { adminSessionMaxAgeMs } from "@/lib/auth/session-rules";
import { runRetention } from "@/lib/cron/retention";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import * as rateLimit from "@/lib/rate-limit";
import type { AdminActionResult } from "@/lib/types/admin";
import {
  captureAuthEmails,
  mergeCookies,
  cookiesFrom,
  openLink,
  removeUsers,
  requestHeaders,
  signIn,
  signUp,
  totpFromUri,
} from "./helpers/auth";

const domain = "admin-panel.example.com";
const password = "Admin-password-long-1";
const skuPrefix = "ADMIN-TEST-";
const ip = "203.0.113.77";
let counter = 0;
let sent: ReturnType<typeof captureAuthEmails>;

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: { email: { endsWith: `@${domain}` } },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.refund.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.auditLog.deleteMany({ where: { entityType: "admin-test" } });
  await removeUsers(`@${domain}`);
}

beforeAll(removeFixtures);
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({
    where: { OR: [{ key: { startsWith: "auth:" } }, { key: { startsWith: "admin:" } }] },
  });
  request.headers = new Headers();
});

async function newUser() {
  const email = `user.${++counter}.${Date.now()}@${domain}`;
  await signUp(email, password);
  await openLink(sent.verify.find((mail) => mail.to === email)!.url);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  return { email, userId: user.id };
}

async function signedInCustomer() {
  const user = await newUser();
  const { cookie } = await signIn(user.email, password);
  return { ...user, cookie };
}

async function signedInAdmin({ twoFactor }: { twoFactor: boolean }) {
  const user = await newUser();
  await grantAdminRole(user.userId);
  let { cookie } = await signIn(user.email, password);
  if (twoFactor) {
    const enabled = await auth.api.enableTwoFactor({
      body: { password },
      headers: requestHeaders({ cookie }),
    });
    if (enabled.method !== "totp") throw new Error("Expected a TOTP setup");
    const { headers } = await auth.api.verifyTOTP({
      body: { code: totpFromUri(enabled.totpURI) },
      headers: requestHeaders({ cookie }),
      returnHeaders: true,
    });
    cookie = mergeCookies(cookie, cookiesFrom(headers));
  }
  return { ...user, cookie };
}

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

const inputSchema = z.object({ value: z.number().int() });
const double = (input: unknown) =>
  runAdminAction(
    { name: "test-double", schema: inputSchema },
    input,
    async ({ value }, context) => ({
      doubled: value * 2,
      context,
    }),
  );

describe("runAdminAction", () => {
  it("refuses a visitor without a session", async () => {
    actAs();
    await expect(double({ value: 2 })).resolves.toEqual({ ok: false, error: "unauthorized" });
  });

  it("refuses a signed-in customer", async () => {
    const customer = await signedInCustomer();
    actAs(customer.cookie);
    await expect(double({ value: 2 })).resolves.toEqual({ ok: false, error: "unauthorized" });
  });

  it("refuses an admin who has not turned 2FA on", async () => {
    const admin = await signedInAdmin({ twoFactor: false });
    actAs(admin.cookie);
    await expect(double({ value: 2 })).resolves.toEqual({ ok: false, error: "unauthorized" });
  });

  it("runs for an admin with 2FA and passes the actor and the address", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    await expect(double({ value: 2 })).resolves.toEqual({
      ok: true,
      data: {
        doubled: 4,
        context: { actorId: admin.userId, actorLabel: `admin:${admin.userId}`, ip },
      },
    });
  });

  it("refuses and ends an admin session older than 8 hours", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    await db.session.updateMany({
      where: { userId: admin.userId },
      data: { createdAt: new Date(Date.now() - adminSessionMaxAgeMs - 60_000) },
    });
    actAs(admin.cookie);
    await expect(double({ value: 2 })).resolves.toEqual({ ok: false, error: "unauthorized" });
    await expect(db.session.count({ where: { userId: admin.userId } })).resolves.toBe(0);
  });

  it("validates the input before the handler runs", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const handler = vi.fn();
    const result = await runAdminAction(
      { name: "test", schema: inputSchema },
      { value: "2" },
      handler,
    );
    expect(result).toEqual({ ok: false, error: "invalid_input" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns the code of a refusal and hides any other error", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const refused = await runAdminAction(
      { name: "test", schema: inputSchema, refusals: ["not_shippable"] },
      { value: 1 },
      async () => {
        throw new AdminActionError("not_shippable");
      },
    );
    expectTypeOf(refused).toEqualTypeOf<AdminActionResult<never, "not_shippable">>();
    expect(refused).toEqual({ ok: false, error: "not_shippable" });
    expect(log).not.toHaveBeenCalled();

    const failed = await runAdminAction(
      { name: "test-save", schema: inputSchema },
      { value: 1 },
      async () => {
        throw Object.assign(new TypeError("jan.kowalski@example.com could not be saved"), {
          code: "P2002",
        });
      },
    );
    expect(failed).toEqual({ ok: false, error: "server_error" });
    // The log says which action failed, with which kind of error and code, never the message.
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]).toEqual([
      "[admin] action failed",
      { action: "test-save", error: "TypeError", code: "P2002" },
    ]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("jan.kowalski");
  });

  it("waits for an asynchronous check of the schema", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const schema = z.object({ value: z.number().refine(async (value) => value > 0) });
    const run = (value: number) =>
      runAdminAction({ name: "test", schema }, { value }, async (data) => data.value);
    await expect(run(1)).resolves.toEqual({ ok: true, data: 1 });
    await expect(run(-1)).resolves.toEqual({ ok: false, error: "invalid_input" });
  });

  it("keeps personal data in the name or code of an error out of the log", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const code of ["600100200", "Kowalski"]) {
      await runAdminAction({ name: "test", schema: inputSchema }, { value: 1 }, async () => {
        throw Object.assign(new Error("failed"), { name: "jan.kowalski@example.com", code });
      });
    }
    const line = ["[admin] action failed", { action: "test", error: "Error" }];
    expect(log.mock.calls).toEqual([line, line]);
  });

  it("treats a refusal the action did not declare as a server error", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = await runAdminAction(
      { name: "test-undeclared", schema: inputSchema, refusals: ["not_shippable"] },
      { value: 1 },
      async () => {
        throw new AdminActionError("other_code");
      },
    );
    expect(result).toEqual({ ok: false, error: "server_error" });
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("lets a redirect of the handler through to Next.js", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(
      runAdminAction({ name: "test", schema: inputSchema }, { value: 1 }, async () =>
        redirect("/admin"),
      ),
    ).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(log).not.toHaveBeenCalled();
  });

  it("answers with a server error and skips the handler when the rate limit cannot be read", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(rateLimit, "consumeRateLimit").mockRejectedValueOnce(new Error("database is down"));
    const handler = vi.fn();
    const result = await runAdminAction(
      { name: "test-limit", schema: inputSchema },
      { value: 1 },
      handler,
    );
    expect(result).toEqual({ ok: false, error: "server_error" });
    expect(handler).not.toHaveBeenCalled();
    expect(log.mock.calls).toEqual([
      ["[admin] action failed", { action: "test-limit", error: "Error" }],
    ]);
  });

  it("stops at the rate limit", async () => {
    const admin = await signedInAdmin({ twoFactor: true });
    actAs(admin.cookie);
    await db.rateLimit.create({
      data: {
        key: `admin:write:user:${hmacSha256(admin.userId)}`,
        count: adminWriteRule.limit,
        resetAt: new Date(Date.now() + 60_000),
      },
    });
    await expect(double({ value: 2 })).resolves.toEqual({ ok: false, error: "rate_limited" });
  });
});

describe("recordAudit", () => {
  const entry = (entityId: string) => ({
    action: "order.status_change",
    entityType: "admin-test",
    entityId,
    before: { status: "PAID" },
    after: { status: "IN_PROGRESS" },
  });

  it("stores who, what, from where, before and after", async () => {
    const entityId = `audit-${Date.now()}`;
    await db.$transaction((tx) => recordAudit(tx, { actorId: "admin-1", ip }, entry(entityId)));
    await expect(db.auditLog.findFirstOrThrow({ where: { entityId } })).resolves.toMatchObject({
      actorId: "admin-1",
      ip,
      action: "order.status_change",
      before: { status: "PAID" },
      after: { status: "IN_PROGRESS" },
    });
  });

  it("disappears with the change when the transaction fails", async () => {
    const entityId = `audit-rollback-${Date.now()}`;
    await expect(
      db.$transaction(async (tx) => {
        await recordAudit(tx, { actorId: "admin-1", ip: null }, entry(entityId));
        throw new Error("change failed");
      }),
    ).rejects.toThrow("change failed");
    await expect(db.auditLog.count({ where: { entityId } })).resolves.toBe(0);
  });
});

describe("runRetention", () => {
  it("removes audit rows older than 12 months and keeps newer ones", async () => {
    const now = new Date();
    const old = new Date(now);
    old.setUTCMonth(old.getUTCMonth() - 12);
    old.setUTCDate(old.getUTCDate() - 1);
    const recent = new Date(now);
    recent.setUTCMonth(recent.getUTCMonth() - 11);
    const base = { actorId: "admin-1", action: "test", entityType: "admin-test", ip };
    await db.auditLog.createMany({
      data: [
        { ...base, entityId: "retention-old", createdAt: old },
        { ...base, entityId: "retention-recent", createdAt: recent },
      ],
    });

    const result = await runRetention(now);

    expect(result.auditLogs).toBeGreaterThanOrEqual(1);
    const left = await db.auditLog.findMany({
      where: { entityId: { startsWith: "retention-" } },
      select: { entityId: true },
    });
    expect(left).toEqual([{ entityId: "retention-recent" }]);
  });
});

type OrderFixture = {
  status: OrderStatus;
  totalGross?: number;
  paidAt?: Date;
  createdAt?: Date;
  customerName?: string;
  paymentMethod?: PaymentMethod;
  paymentProvider?: string;
  items?: { sku: string; name: string; quantity: number }[];
  refund?: { amountGross: number; status: PaymentStatus; createdAt: Date };
};

async function createOrder({
  status,
  totalGross = 5000,
  paidAt,
  createdAt,
  customerName = "Marek Wiśniewski",
  paymentMethod = PaymentMethod.ONLINE,
  paymentProvider = "mock",
  items = [],
  refund,
}: OrderFixture) {
  const order = await db.order.create({
    data: {
      status,
      accessTokenHash: randomBytes(32).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email: `klient.${++counter}@${domain}`,
      emailHmac: "admin-test",
      phone: "600100200",
      customerName,
      shippingCarrier: ShippingCarrier.INPOST_LOCKER,
      shippingName: "InPost Paczkomat",
      shippingGross: 0,
      shippingVatRate: 23,
      itemsGross: totalGross,
      totalGross,
      estimatedDispatchDays: 2,
      paymentMethod,
      paidAt,
      ...(createdAt ? { createdAt } : {}),
      items: {
        create: items.map((item) => ({
          ...item,
          sku: `${skuPrefix}${item.sku}`,
          unitGross: 1000,
          regularUnitGross: 1000,
          vatRate: 23,
          lineTotalGross: 1000 * item.quantity,
          dispatchDays: 2,
        })),
      },
      payments: {
        create: { method: paymentMethod, provider: paymentProvider, amountGross: totalGross },
      },
    },
    include: { payments: true },
  });
  if (refund) {
    await db.refund.create({
      data: { orderId: order.id, paymentId: order.payments[0]!.id, items: [], ...refund },
    });
  }
  return order;
}

describe("getDashboard", () => {
  // Sales are counted in a year no other test writes to, so other suites' orders stay out.
  const now = new Date("2001-06-15T10:00:00Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

  it("sums sales by the payment day, net of successful refunds", async () => {
    await createOrder({
      status: OrderStatus.DELIVERED,
      totalGross: 10000,
      paidAt: daysAgo(1),
      refund: { amountGross: 2500, status: PaymentStatus.SUCCEEDED, createdAt: daysAgo(0.1) },
    });
    // 23:30 UTC on 12.06 is 13.06 in Warsaw.
    await createOrder({
      status: OrderStatus.SHIPPED,
      totalGross: 4000,
      paidAt: new Date("2001-06-12T23:30:00Z"),
      refund: { amountGross: 4000, status: PaymentStatus.PENDING, createdAt: daysAgo(1) },
    });
    await createOrder({ status: OrderStatus.DELIVERED, totalGross: 7000, paidAt: daysAgo(40) });
    await createOrder({ status: OrderStatus.CANCELLED, totalGross: 99999 });

    const dashboard = await getDashboard(now);

    expect(dashboard.sales).toEqual({
      currentGross: 11500,
      previousGross: 7000,
      changePercent: 64,
      orderCount: 2,
      averageBasketGross: 7000,
    });
    expect(dashboard.dailySales).toHaveLength(14);
    expect(dashboard.dailySales.slice(-3)).toEqual([
      { day: "2001-06-13", gross: 4000 },
      { day: "2001-06-14", gross: 10000 },
      { day: "2001-06-15", gross: -2500 },
    ]);
  });

  it("counts what waits for the owner", async () => {
    const before = await getDashboard();
    const paidBefore = await countPaidOrders();

    await createOrder({
      status: OrderStatus.PAID,
      paidAt: new Date(),
      items: [
        { sku: "A", name: "Uchwyt A", quantity: 2 },
        { sku: "B", name: "Stojak B", quantity: 1 },
      ],
    });
    await createOrder({
      status: OrderStatus.IN_PROGRESS,
      paidAt: new Date(),
      items: [{ sku: "A", name: "Uchwyt A", quantity: 3 }],
    });
    // Sent, cancelled and unpaid orders need no printing.
    await createOrder({
      status: OrderStatus.SHIPPED,
      paidAt: new Date(),
      items: [{ sku: "A", name: "Uchwyt A", quantity: 50 }],
    });
    await createOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      paymentProvider: manualPaymentProviderId,
      items: [{ sku: "B", name: "Stojak B", quantity: 50 }],
    });
    // An online payment in progress is not a transfer to confirm.
    await createOrder({ status: OrderStatus.AWAITING_PAYMENT });

    const after = await getDashboard();

    expect(after.toShipCount - before.toShipCount).toBe(2);
    expect(after.transfersToConfirmCount - before.transfersToConfirmCount).toBe(1);
    expect(after.toPrint.total - before.toPrint.total).toBe(6);
    expect(after.toPrint.rows.filter((row) => row.sku.startsWith(skuPrefix))).toEqual([
      { sku: `${skuPrefix}A`, name: "Uchwyt A", quantity: 5 },
      { sku: `${skuPrefix}B`, name: "Stojak B", quantity: 1 },
    ]);
    await expect(countPaidOrders()).resolves.toBe(paidBefore + 1);
  });

  it("lists the five newest orders, newest first, with shortened names", async () => {
    // Later than any order of another suite, so exactly these come first.
    const start = Date.now() + 60_000;
    const numbers: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const order = await createOrder({
        status: OrderStatus.NEW,
        customerName: "Anna Kowalska",
        createdAt: new Date(start + index * 1000),
      });
      numbers.push(order.number);
    }
    const { recentOrders } = await getDashboard();
    expect(recentOrders.map(({ number }) => number)).toEqual(numbers.slice(1).reverse());
    expect(recentOrders[0]).toMatchObject({ customerName: "Anna K.", status: OrderStatus.NEW });
  });
});
