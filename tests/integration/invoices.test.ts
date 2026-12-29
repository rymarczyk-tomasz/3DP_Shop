import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  revalidatePath: vi.fn(),
}));

import { POST as adminPdf } from "@/app/api/admin/invoices/[id]/pdf/route";
import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { POST as customerPdf } from "@/app/api/invoices/pdf/route";
import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { buildAccountExport } from "@/lib/account/export";
import { listAccountOrders } from "@/lib/account/orders";
import { checkInvoice, issueOrderInvoice, retryInvoice } from "@/lib/admin/invoice-actions";
import { getAdminOrder } from "@/lib/admin/order-details";
import * as passwordCheck from "@/lib/auth/password-check";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { invoiceLeaseMs, issueInvoice, issueOrderInvoices } from "@/lib/invoices/issue";
import { retryInvoices } from "@/lib/invoices/retry";
import { createOrderAccessToken } from "@/lib/orders/access-token";
import { anonymizeOrder } from "@/lib/orders/anonymize";
import { createRefund } from "@/lib/orders/create-refund";
import { markOrderPaid } from "@/lib/orders/mark-paid";
import { getOrderView } from "@/lib/orders/order-view";
import { warsawDayKey } from "@/lib/warsaw-day";
import { fakeFakturownia, fakturowniaEnv } from "../unit/helpers/fakturownia-fake";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, origin, removeUsers, requestHeaders } from "./helpers/auth";
import { createPaidOrder, removeOrders } from "./helpers/orders";

const domain = "invoices.example.com";
const emailHmac = "invoices-test";
const buyer = {
  nip: "1234563218",
  companyName: "Strzelnica Testowa",
  address: { street: "Leśna 1", postalCode: "00-001", city: "Warszawa", country: "PL" },
};
const minuteMs = 60_000;
const later = (minutes: number) => new Date(Date.now() + minutes * minuteMs);

let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let customer: { userId: string; cookie: string };
let stranger: { cookie: string };
let mails: MailMessage[] = [];
let logged: string[] = [];
let account: ReturnType<typeof fakeFakturownia>;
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
  stranger = await signedInCustomer();
});
afterAll(removeFixtures);

beforeEach(async () => {
  vi.restoreAllMocks();
  mails = [];
  logged = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  for (const level of ["error", "warn", "info"] as const) {
    vi.spyOn(console, level).mockImplementation((...parts) => {
      logged.push(parts.map(String).join(" "));
    });
  }
  // Rows of an earlier test would answer to retryInvoices() here.
  await removeOrders(emailHmac);
  await db.rateLimit.deleteMany({
    where: { OR: [{ key: { startsWith: "admin:" } }, { key: { startsWith: "invoice-pdf:" } }] },
  });
  request.headers = requestHeaders({ ip: "203.0.113.91", cookie: admin.cookie });
  account = connect();
});

afterEach(() => {
  // Whatever the test did, no personal data went to the logs.
  expect(logged.join("\n")).not.toMatch(/1234563218|Strzelnica|Leśna|very-secret|@/);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function connect(env: Partial<typeof fakturowniaEnv> = {}) {
  const fake = fakeFakturownia();
  for (const [name, value] of Object.entries({ ...fakturowniaEnv, ...env })) {
    vi.stubEnv(name, value);
  }
  vi.stubGlobal("fetch", fake.handler);
  return fake;
}

const paid = (data: Partial<Prisma.OrderUncheckedCreateInput> = {}) =>
  createPaidOrder(
    { emailHmac, domain },
    {
      wantsInvoice: true,
      invoiceData: buyer,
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
    },
  );
const unpaid = (data: Partial<Prisma.OrderUncheckedCreateInput> = {}) =>
  paid({
    status: OrderStatus.AWAITING_PAYMENT,
    paidAt: null,
    payments: { create: { method: "BANK_TRANSFER", provider: "manual", amountGross: 16_500 } },
    ...data,
  });
type TestOrder = Awaited<ReturnType<typeof paid>>;

const pay = (order: TestOrder) =>
  markOrderPaid({
    payment: { paymentId: order.payments[0]!.id },
    amountGross: 16_500,
    currency: "PLN",
    actorLabel: "webhook:mock",
  });

// Paid and with an invoice, the way it happens in the shop.
async function invoiced(data?: Partial<Prisma.OrderUncheckedCreateInput>) {
  const order = await unpaid(data);
  await pay(order);
  return order;
}

type Pieces = { holder?: number; stand?: number; shipping?: boolean };
const amountOf = ({ holder = 0, stand = 0, shipping = false }: Pieces) =>
  [0, 3333, 6667, 10_000][holder]! + stand * 5000 + (shipping ? 1500 : 0);

async function refund(order: TestOrder, pieces: Pieces, amount = amountOf(pieces)) {
  const seen = await db.refund.count({ where: { orderId: order.id } });
  return createRefund(
    {
      orderId: order.id,
      what: {
        kind: "order",
        selections: [
          { orderItemId: `${order.id}-holder`, quantity: pieces.holder ?? 0 },
          { orderItemId: `${order.id}-stand`, quantity: pieces.stand ?? 0 },
        ].filter(({ quantity }) => quantity > 0),
        includeShipping: pieces.shipping ?? false,
      },
      seenRefundCount: seen,
      seenAmountGross: amount,
      transfer: { day: warsawDayKey(new Date()), reference: null },
    },
    { actorLabel: `admin:${admin.userId}`, audit: { actorId: admin.userId, ip: null } },
  );
}

const documents = (order: { id: string }) =>
  db.invoice.findMany({ where: { orderId: order.id }, orderBy: { sequence: "asc" } });
const eventTypes = async (order: { id: string }) =>
  (await db.orderEvent.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } })).map(
    ({ type }) => type,
  );
const mailsWith = (text: string) => mails.filter(({ subject }) => subject.includes(text));
const statusOf = async ({ id }: { id: string }) =>
  (await db.order.findUniqueOrThrow({ where: { id } })).status;

describe("an invoice after the payment", () => {
  it("is issued once, for what the customer paid, and goes out as a PDF", async () => {
    const order = await invoiced();
    expect(account.invoices).toHaveLength(1);
    const { sent: document } = account.invoices[0]!;
    expect(document).toMatchObject({
      kind: "vat",
      oid: `${order.number}-${order.id.slice(-8)}`,
      buyer_tax_no: "1234563218",
      paid: "165.00",
      payment_type: "transfer",
      sell_date: warsawDayKey(new Date()),
    });
    expect(document.positions.map((line) => line.total_price_gross)).toEqual([
      "100.00",
      "50.00",
      "15.00",
    ]);
    expect(await documents(order)).toMatchObject([
      { kind: "INVOICE", status: "ISSUED", number: "FV/1000/2026", externalId: "1000" },
    ]);
    const [mail] = mailsWith("FV/1000/2026");
    expect(mail).toMatchObject({ to: order.email });
    expect(mail!.attachments).toMatchObject([
      { filename: "FV-1000-2026.pdf", contentType: "application/pdf" },
    ]);
    expect(mail!.html).not.toContain("fakturownia");
    expect(await eventTypes(order)).toContain("INVOICE_ISSUED");
  });

  it("is not issued for an order without the wish", async () => {
    const order = await invoiced({ wantsInvoice: false, invoiceData: undefined });
    expect(await documents(order)).toEqual([]);
    expect(account.calls).toEqual([]);
  });

  it("comes once from repeated and parallel notifications", async () => {
    const order = await unpaid();
    await Promise.all([pay(order), pay(order), pay(order)]);
    await pay(order);
    await retryInvoices(later(600));
    expect(account.posts()).toBe(1);
    expect(mailsWith("FV/")).toHaveLength(1);
  });

  it("is issued after a late payment too", async () => {
    const order = await invoiced({ status: OrderStatus.CANCELLED });
    expect(await statusOf(order)).toBe("PAID");
    expect(await documents(order)).toMatchObject([{ status: "ISSUED" }]);
  });

  it("never stands in the way of the payment", async () => {
    account.state.down = true;
    const order = await unpaid();
    await expect(pay(order)).resolves.toBe("paid");
    expect(await documents(order)).toMatchObject([{ status: "PENDING", attempts: 1 }]);
    expect(mailsWith("FV/")).toHaveLength(0);

    account.state.down = false;
    // Not before its time, then once.
    await retryInvoices();
    expect(account.posts()).toBe(1);
    await retryInvoices(later(5));
    await retryInvoices(later(60));
    expect(account.invoices).toHaveLength(1);
    expect(await documents(order)).toMatchObject([{ status: "ISSUED" }]);
    expect(mailsWith("FV/")).toHaveLength(1);
  });

  it("is not even queued without a provider", async () => {
    vi.stubEnv("INVOICE_PROVIDER", "fakturownia");
    vi.stubEnv("FAKTUROWNIA_API_TOKEN", "");
    const order = await invoiced();
    expect(await statusOf(order)).toBe("PAID");
    expect(await documents(order)).toEqual([]);
    expect((await getAdminOrder(order.number))!.invoices).toMatchObject({
      form: null,
      notConfigured: true,
    });
  });
});

describe("one invoice for one order", () => {
  it("finds the document whose confirmation was lost", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    expect(account.invoices).toHaveLength(1);
    expect(await documents(order)).toMatchObject([{ status: "PENDING", number: null }]);

    await retryInvoices(later(5));
    expect(account.posts()).toBe(1);
    expect(await documents(order)).toMatchObject([{ status: "ISSUED", number: "FV/1000/2026" }]);
  });

  it("takes the existing document when the provider refuses a second one", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    // As if the first search had missed it: the refusal of a duplicate leads to it as well.
    await db.invoice.updateMany({ where: { orderId: order.id }, data: { requestedAt: null } });
    expect(await issueOrderInvoices(order.id)).toEqual(["issued"]);
    expect(account.invoices).toHaveLength(1);
    expect(await documents(order)).toMatchObject([{ number: "FV/1000/2026", problem: null }]);
  });

  it("does not take a duplicate it cannot see yet for a refused invoice", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    const hidden = account.invoices.splice(0);
    account.accidents.push({ status: 422, body: { message: { oid: ["zajęty"] } } });
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([{ status: "PENDING", problem: null }]);
    expect(await issueOrderInvoice({ orderId: order.id, buyer })).toMatchObject({
      error: "invoice_in_progress",
    });
    account.invoices.push(...hidden);
    await retryInvoices(later(30));
    expect(await documents(order)).toMatchObject([{ status: "ISSUED", number: "FV/1000/2026" }]);
  });

  it("lets only one of many callers through", async () => {
    account.state.down = true;
    const order = await invoiced();
    account.state.down = false;
    const [invoice] = await documents(order);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => issueInvoice(invoice!.id, later(5))),
    );
    expect(results.toSorted()).toEqual(["issued", "skipped", "skipped", "skipped", "skipped"]);
    expect(account.invoices).toHaveLength(1);
  });

  it("does not let an attempt whose lease ran out write anything", async () => {
    account.state.down = true;
    const order = await invoiced();
    account.state.down = false;
    const [invoice] = await documents(order);
    const original = account.handler.getMockImplementation()!;
    let second: Promise<string> | undefined;
    account.handler.mockImplementation(async (input, init) => {
      const answer = await original(input, init);
      if (init?.method === "POST" && !second) {
        second = issueInvoice(invoice!.id, new Date(later(5).getTime() + invoiceLeaseMs + 1));
        await second;
      }
      return answer;
    });
    expect(await issueInvoice(invoice!.id, later(5))).toBe("skipped");
    expect(await second).toBe("issued");
    expect(account.invoices).toHaveLength(1);
    expect(mailsWith("FV/")).toHaveLength(1);
  });
});

describe("a refused invoice", () => {
  const refusal = { status: 422, body: { message: { buyer_tax_no: ["1234563218 zły"] } } };

  it("waits for the owner, who hears about it once", async () => {
    account.accidents.push(refusal);
    const order = await invoiced();
    expect(await documents(order)).toMatchObject([{ status: "FAILED", problem: "refused" }]);
    await retryInvoices(later(600));
    expect(account.posts()).toBe(1);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
    expect(mailsWith("Faktura wymaga uwagi")[0]!.text).not.toContain("1234563218");

    const answer = await issueOrderInvoice({
      orderId: order.id,
      buyer: { ...buyer, nip: "526-000-12-46" },
    });
    expect(answer).toEqual({ ok: true, data: { outcome: "ready" } });
    expect(account.invoices[0]!.sent.buyer_tax_no).toBe("5260001246");
  });

  it("reports missing data without asking the provider", async () => {
    const order = await invoiced({ invoiceData: { nip: "1234563218", companyName: "X" } });
    expect(await documents(order)).toMatchObject([{ problem: "buyer_incomplete" }]);
    expect(account.calls).toEqual([]);
  });

  it("keeps trying when only the key is refused, and tells the owner after a while", async () => {
    account.accidents.push(...Array.from({ length: 5 }, () => ({ status: 401 })));
    const order = await invoiced();
    for (let run = 1; run < 5; run++) await retryInvoices(later(run * 600));
    expect(await documents(order)).toMatchObject([{ status: "PENDING", attempts: 5 }]);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
    await retryInvoices(later(6000));
    expect(await documents(order)).toMatchObject([{ status: "ISSUED" }]);
  });

  it("is held back when the provider counts another total", async () => {
    account.state.roundingError = 1;
    const order = await invoiced();
    expect(await documents(order)).toMatchObject([{ status: "ISSUED", problem: "total_mismatch" }]);
    expect(mailsWith("FV/")).toHaveLength(0);
    expect((await getOrderView(order.id)).documents).toEqual([]);
    const [invoice] = await documents(order);
    expect(await checkInvoice({ orderId: order.id, invoiceId: invoice!.id })).toMatchObject({
      data: { outcome: "problem" },
    });

    account.invoices[0]!.price_gross = "165.00";
    // The job notices on its own that the owner has put it right.
    await retryInvoices(later(120));
    expect(mailsWith("FV/")).toHaveLength(1);
  });

  it("is held back when the provider does not say what it counted", async () => {
    const order = await unpaid();
    const original = account.handler.getMockImplementation()!;
    account.handler.mockImplementation(async (input, init) => {
      const answer = await original(input, init);
      const body = (await answer.json()) as Record<string, unknown>;
      return Response.json({ ...body, price_gross: null });
    });
    await pay(order);
    expect(await documents(order)).toMatchObject([{ problem: "total_mismatch" }]);
    expect(mailsWith("FV/")).toHaveLength(0);
  });

  it("holds back a correction that differs from the refund by a grosz", async () => {
    const order = await invoiced();
    account.state.roundingError = 1;
    await refund(order, { holder: 1 });
    expect(await documents(order)).toMatchObject([
      { problem: null },
      { status: "ISSUED", problem: "total_mismatch" },
    ]);
    expect(mailsWith("Faktura korygująca")).toHaveLength(0);
    account.invoices[1]!.price_gross = "-33.33";
    await retryInvoices(later(120));
    expect(mailsWith("Faktura korygująca")).toHaveLength(1);
  });
});

describe("corrections", () => {
  it("follow every refund and end at zero", async () => {
    const order = await invoiced();
    await refund(order, { holder: 1 });
    await refund(order, { shipping: true });
    await refund(order, { holder: 2, stand: 1 }, 6667 + 5000);
    expect(await statusOf(order)).toBe("REFUNDED");
    const [, ...corrections] = account.invoices;
    expect(corrections.map(({ price_gross }) => price_gross)).toEqual([
      "-33.33",
      "-15.00",
      "-116.67",
    ]);
    expect(corrections.every(({ sent }) => sent.invoice_id === "1000")).toBe(true);
    expect(await documents(order)).toMatchObject([
      { kind: "INVOICE" },
      { kind: "CORRECTION", status: "ISSUED", number: "KOR/1001/2026" },
      { kind: "CORRECTION", status: "ISSUED" },
      { kind: "CORRECTION", status: "ISSUED" },
    ]);
    expect(mailsWith("Faktura korygująca")).toHaveLength(3);
  });

  it("wait for the invoice and then come in order", async () => {
    account.state.down = true;
    const order = await invoiced();
    await refund(order, { holder: 1 });
    await refund(order, { stand: 1 });
    expect(await documents(order)).toMatchObject([
      { status: "PENDING", number: null },
      { status: "PENDING", attempts: 0 },
      { status: "PENDING", attempts: 0 },
    ]);
    account.state.down = false;
    await retryInvoices(later(600));
    expect(account.invoices.map(({ sent, price_gross }) => [sent.kind, price_gross])).toEqual([
      ["vat", "165.00"],
      ["correction", "-33.33"],
      ["correction", "-50.00"],
    ]);
  });

  it("are issued once when their confirmation is lost", async () => {
    const order = await invoiced();
    account.accidents.push("lost");
    await refund(order, { holder: 1 });
    await retryInvoices(later(600));
    expect(account.invoices).toHaveLength(2);
    expect(await documents(order)).toMatchObject([{}, { number: "KOR/1001/2026" }]);
  });

  it("are not needed when everything went back before the invoice", async () => {
    account.accidents.push({ status: 401 });
    const order = await invoiced();
    await refund(order, { holder: 3, stand: 1, shipping: true });
    expect(await documents(order)).toMatchObject([
      { status: "CANCELLED" },
      { status: "CANCELLED" },
    ]);
    expect(account.invoices).toHaveLength(0);
    expect(await eventTypes(order)).toContain("INVOICE_NOT_NEEDED");
  });

  it("still come when the invoice of a wholly refunded order may exist", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    await refund(order, { holder: 3, stand: 1, shipping: true });
    expect(await documents(order)).toMatchObject([
      { status: "ISSUED", number: "FV/1000/2026" },
      { status: "ISSUED" },
    ]);
    expect(account.invoices.map(({ price_gross }) => price_gross)).toEqual(["165.00", "-165.00"]);
  });

  it("do not give up on an invoice that turns up only later", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    const hidden = account.invoices.splice(0);
    await refund(order, { holder: 3, stand: 1, shipping: true });
    expect(await documents(order)).toMatchObject([{ status: "PENDING" }, { status: "PENDING" }]);
    account.invoices.push(...hidden);
    await retryInvoices(later(30));
    expect(await documents(order)).toMatchObject([{ status: "ISSUED" }, { status: "ISSUED" }]);

    account.accidents.push("lost");
    const other = await invoiced();
    account.invoices.pop();
    // The first call was long ago, but the last one that may have created it was not.
    await db.invoice.updateMany({
      where: { orderId: other.id },
      data: { createdAt: later(-300), attempts: 3 },
    });
    await refund(other, { holder: 3, stand: 1, shipping: true });
    expect(await documents(other)).toMatchObject([{ status: "PENDING" }, { status: "PENDING" }]);
    await retryInvoices(later(90));
    expect(await documents(other)).toMatchObject([
      { status: "CANCELLED" },
      { status: "CANCELLED" },
    ]);
  });

  it("do not exist for an order without an invoice or for a second payment", async () => {
    const without = await paid({ wantsInvoice: false, invoiceData: undefined });
    await refund(without, { holder: 1 });
    expect(await documents(without)).toEqual([]);

    const order = await invoiced();
    const extra = await db.payment.create({
      data: {
        orderId: order.id,
        method: "BANK_TRANSFER",
        provider: "manual",
        amountGross: 16_500,
        status: "SUCCEEDED",
        receivedAt: later(1),
      },
    });
    await createRefund(
      {
        orderId: order.id,
        what: { kind: "overpayment", paymentId: extra.id },
        seenRefundCount: 0,
        seenAmountGross: 16_500,
        transfer: { day: warsawDayKey(new Date()), reference: null },
      },
      { actorLabel: `admin:${admin.userId}`, audit: { actorId: admin.userId, ip: null } },
    );
    expect(await db.refund.count({ where: { orderId: order.id, overpayment: true } })).toBe(1);
    expect(await documents(order)).toHaveLength(1);
  });

  it("are issued for an anonymised order, but nobody gets an e-mail", async () => {
    const order = await invoiced({ status: OrderStatus.AWAITING_PAYMENT });
    await db.$transaction((tx) => anonymizeOrder(tx, { ...order, wantsInvoice: true }, new Date()));
    mails = [];
    await refund(order, { holder: 1 });
    expect(await documents(order)).toMatchObject([{}, { status: "ISSUED" }]);
    expect(account.invoices[1]!.sent.buyer_tax_no).toBe("1234563218");
    expect(mailsWith("Faktura korygująca")).toHaveLength(0);
  });
});

describe("KSeF", () => {
  beforeEach(() => {
    account = connect({ FAKTUROWNIA_KSEF: "true" });
  });

  it("holds the invoice and its corrections until KSeF gives a number", async () => {
    const order = await invoiced();
    expect(account.sends()).toBe(1);
    expect(await documents(order)).toMatchObject([{ status: "ISSUED", ksefStatus: "PROCESSING" }]);
    expect(mailsWith("FV/")).toHaveLength(0);
    expect((await getOrderView(order.id)).documents).toEqual([]);
    await refund(order, { holder: 1 });
    expect(account.posts()).toBe(1);

    account.answerFromKsef("ok", "1234563218-20270104-ABC-01");
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([
      { ksefStatus: "ACCEPTED", ksefNumber: "1234563218-20270104-ABC-01" },
      { kind: "CORRECTION", status: "ISSUED", ksefStatus: "PROCESSING" },
    ]);
    expect(account.sends()).toBe(2);
    expect(mailsWith("FV/")).toHaveLength(1);
    expect(await eventTypes(order)).toContain("INVOICE_KSEF_ACCEPTED");
  });

  it("tells the owner about a rejection and goes on once it is put right", async () => {
    const order = await invoiced();
    account.answerFromKsef("send_error");
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([{ ksefStatus: "REJECTED" }]);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
    // Never sent again by the shop.
    await retryInvoices(later(120));
    expect(account.sends()).toBe(1);

    account.answerFromKsef("ok", "KSEF-1");
    await retryInvoices(later(240));
    expect(await documents(order)).toMatchObject([{ ksefStatus: "ACCEPTED" }]);
    expect(mailsWith("FV/")).toHaveLength(1);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
  });

  it("repeats a broken connection to KSeF only a few times", async () => {
    account.state.ksefAnswer = "server_error";
    const order = await invoiced();
    for (let run = 1; run < 8; run++) await retryInvoices(later(run * 5));
    expect(account.sends()).toBe(4);
    expect(await documents(order)).toMatchObject([{ ksefStatus: "REJECTED" }]);
    expect(account.posts()).toBe(1);
  });

  it("holds an invoice somebody changed while it waited for KSeF", async () => {
    const order = await invoiced();
    account.invoices[0]!.price_gross = "150.00";
    account.answerFromKsef("ok", "KSEF-1");
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([
      { ksefStatus: "ACCEPTED", problem: "total_mismatch" },
    ]);
    expect(mailsWith("FV/")).toHaveLength(0);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
  });

  it("gives out no invoice that is only in the demo KSeF, unless it is being tested", async () => {
    const order = await invoiced();
    account.answerFromKsef("demo_ok", "DEMO-1");
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([{ ksefStatus: "REJECTED" }]);
    expect((await getOrderView(order.id)).documents).toEqual([]);
    vi.stubEnv("FAKTUROWNIA_KSEF", "demo");
    await retryInvoices(later(120));
    expect(await documents(order)).toMatchObject([{ ksefStatus: "DEMO" }]);
    expect((await getOrderView(order.id)).documents).toHaveLength(1);
  });

  it("reports a document that KSeF refused before the shop heard of it", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    account.invoices[0]!.gov_status = "send_error";
    await retryInvoices(later(5));
    expect(await documents(order)).toMatchObject([{ ksefStatus: "REJECTED" }]);
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
  });

  it("stops asking after a few sends and tells the owner after a day of silence", async () => {
    account.state.ksefAnswer = null;
    const order = await invoiced();
    for (let run = 1; run < 8; run++) await retryInvoices(later(run * 5));
    expect(account.sends()).toBe(4);
    account.state.down = true;
    await retryInvoices(later(25 * 60));
    expect(mailsWith("Faktura wymaga uwagi")).toHaveLength(1);
    expect(await documents(order)).toMatchObject([{ ksefStatus: "PROCESSING" }]);
  });

  it("does not send a document with a wrong total", async () => {
    account.state.roundingError = -1;
    const order = await invoiced();
    await retryInvoices(later(5));
    expect(account.sends()).toBe(0);
    expect(await documents(order)).toMatchObject([{ problem: "total_mismatch" }]);
  });
});

describe("the panel", () => {
  it("issues an invoice for an older order, with corrections of its refunds", async () => {
    const order = await paid({ wantsInvoice: false, invoiceData: undefined });
    await refund(order, { holder: 1 });
    expect((await getAdminOrder(order.number))!.invoices).toMatchObject({
      documents: [],
      form: { nip: "" },
    });
    const answer = await issueOrderInvoice({ orderId: order.id, buyer });
    expect(answer).toEqual({ ok: true, data: { outcome: "ready" } });
    expect(account.invoices.map(({ price_gross }) => price_gross)).toEqual(["165.00", "-33.33"]);

    const again = await issueOrderInvoice({ orderId: order.id, buyer });
    expect(again).toEqual({ ok: false, error: "invoice_exists" });
    const audits = await db.auditLog.findMany({ where: { entityId: order.id } });
    expect(audits.map(({ action }) => action)).toContain("order.invoice_request");
    expect(JSON.stringify(audits)).not.toMatch(/1234563218|Strzelnica/);
  });

  it("issues one invoice for two clicks and the job at once", async () => {
    const order = await paid();
    const click = () => issueOrderInvoice({ orderId: order.id, buyer });
    await Promise.all([click(), click(), retryInvoices(later(5))]);
    expect(account.invoices).toHaveLength(1);
  });

  it("does not mix the buyers of two admins", async () => {
    const order = await paid();
    const other = { ...buyer, nip: "5260001246" };
    const answers = await Promise.all(
      [buyer, other].map((data) => issueOrderInvoice({ orderId: order.id, buyer: data })),
    );
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    const winner = answers[0]!.ok ? buyer.nip : other.nip;
    expect(account.invoices.map(({ sent }) => sent.buyer_tax_no)).toEqual([winner]);
  });

  it("does not change the buyer while the provider may have the document", async () => {
    account.accidents.push("lost");
    const order = await invoiced();
    const other = { ...buyer, nip: "5260001246" };
    expect(await issueOrderInvoice({ orderId: order.id, buyer: other })).toEqual({
      ok: false,
      error: "invoice_in_progress",
    });
    const [invoice] = await documents(order);
    expect(await retryInvoice({ orderId: order.id, invoiceId: invoice!.id })).toEqual({
      ok: true,
      data: { outcome: "ready" },
    });
    expect(account.invoices).toHaveLength(1);
  });

  it("refuses an unpaid order, a wrong NIP, another order's document and a customer", async () => {
    const order = await unpaid();
    expect(await issueOrderInvoice({ orderId: order.id, buyer })).toMatchObject({
      error: "status_changed",
    });
    expect(
      await issueOrderInvoice({ orderId: order.id, buyer: { ...buyer, nip: "1234563219" } }),
    ).toMatchObject({ error: "invalid_input" });
    const [invoice] = await documents(await invoiced());
    expect(await retryInvoice({ orderId: order.id, invoiceId: invoice!.id })).toMatchObject({
      error: "not_found",
    });
    expect(await checkInvoice({ orderId: order.id, invoiceId: invoice!.id })).toMatchObject({
      error: "not_found",
    });
    request.headers = requestHeaders({ cookie: customer.cookie });
    expect(await issueOrderInvoice({ orderId: order.id, buyer })).toMatchObject({
      error: "unauthorized",
    });
  });
});

describe("the PDF", () => {
  const headersOf = (cookie?: string, site = "same-origin") => {
    const headers = requestHeaders({ ip: "203.0.113.92", cookie });
    headers.set("sec-fetch-site", site);
    headers.set("content-type", "application/json");
    return headers;
  };
  const asCustomer = (body: unknown, cookie?: string, site?: string) =>
    customerPdf(
      new Request(`${origin}/api/invoices/pdf`, {
        method: "POST",
        headers: headersOf(cookie, site),
        body: JSON.stringify(body),
      }),
    );
  const asAdmin = (id: string, cookie: string) =>
    adminPdf(
      new Request(`${origin}/api/admin/invoices/${id}/pdf`, {
        method: "POST",
        headers: headersOf(cookie),
      }),
      { params: Promise.resolve({ id }) },
    );

  it("goes to the owner, to the holder of the order link and to the admin only", async () => {
    const access = createOrderAccessToken(new Date());
    const order = await invoiced({
      userId: customer.userId,
      accessTokenHash: access.tokenHash,
      accessTokenExpiresAt: access.expiresAt,
    });
    const other = createOrderAccessToken(new Date());
    await invoiced({ accessTokenHash: other.tokenHash, accessTokenExpiresAt: other.expiresAt });
    const invoiceId = (await documents(order))[0]!.id;

    const own = await asCustomer({ invoiceId }, customer.cookie);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-disposition")).toBe('attachment; filename="FV-1000-2026.pdf"');
    expect(own.headers.get("cache-control")).toBe("no-store");
    expect(await own.text()).toContain("%PDF-");
    expect((await asCustomer({ invoiceId, token: access.token })).status).toBe(200);

    expect((await asCustomer({ invoiceId })).status).toBe(401);
    expect((await asCustomer({ invoiceId }, stranger.cookie)).status).toBe(404);
    expect((await asCustomer({ invoiceId, token: other.token })).status).toBe(404);
    // A wrong token does not fall back to the session.
    expect((await asCustomer({ invoiceId, token: "x" }, customer.cookie)).status).toBe(404);
    expect((await asCustomer({ invoiceId }, customer.cookie, "cross-site")).status).toBe(403);

    expect((await asAdmin(invoiceId, admin.cookie)).status).toBe(200);
    expect((await asAdmin(invoiceId, customer.cookie)).status).toBe(401);
    expect(
      await db.auditLog.count({ where: { entityId: invoiceId, action: "order.invoice_download" } }),
    ).toBe(1);
    await db.auditLog.deleteMany({ where: { entityId: invoiceId } });

    const { orders } = await listAccountOrders(customer.userId, 1);
    expect(orders.find(({ number }) => number === order.number)!.invoices).toEqual([
      { id: invoiceId, kind: "INVOICE", number: "FV/1000/2026" },
    ]);
    const data = await buildAccountExport(customer.userId);
    expect(data.orders[0]!.invoices).toMatchObject([{ number: "FV/1000/2026" }]);
  });

  it("says that the provider is down and limits the downloads", async () => {
    const order = await invoiced({ userId: customer.userId });
    const invoiceId = (await documents(order))[0]!.id;
    account.state.down = true;
    const answer = await asCustomer({ invoiceId }, customer.cookie);
    expect(answer.status).toBe(502);
    expect(await answer.json()).toEqual({ error: "unavailable" });
    for (let i = 1; i < 30; i++) await asCustomer({ invoiceId }, stranger.cookie);
    expect((await asCustomer({ invoiceId }, customer.cookie)).status).toBe(429);
  });

  it("is sent by the job when it could not be read for the e-mail", async () => {
    const order = await unpaid();
    const original = account.handler.getMockImplementation()!;
    account.handler.mockImplementation(async (input, init) =>
      String(input).endsWith(".pdf") ? new Response("", { status: 503 }) : original(input, init),
    );
    await pay(order);
    expect(await documents(order)).toMatchObject([{ status: "ISSUED" }]);
    expect(mailsWith("FV/")).toHaveLength(0);
    account.handler.mockImplementation(original);
    await db.$executeRaw`
      UPDATE "Notification" SET "updatedAt" = now() - interval '1 hour' WHERE "orderId" = ${order.id}`;
    const run = await cronPost(
      new Request(`${origin}/api/cron/retry-post-payment`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
      { params: Promise.resolve({ job: "retry-post-payment" }) },
    );
    expect(run.status).toBe(200);
    expect(mailsWith("FV/")).toHaveLength(1);
  });
});

describe("the mock provider", () => {
  it("lets the whole path work without an account", async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    const order = await invoiced();
    await refund(order, { holder: 1 });
    expect(await documents(order)).toMatchObject([
      { provider: "mock", status: "ISSUED" },
      { provider: "mock", status: "ISSUED" },
    ]);
    expect(mailsWith("TEST-FV")[0]!.attachments![0]!.content.toString("latin1")).toContain("%PDF-");
  });
});
