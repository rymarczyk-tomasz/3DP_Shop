import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createP24Client } from "@/lib/integrations/p24/client";
import type { P24Config } from "@/lib/integrations/p24/config";
import { createP24PaymentProvider } from "@/lib/integrations/p24/payments";
import {
  notificationSign,
  refundNotificationSign,
  type P24RefundFields,
  type P24TransactionFields,
} from "@/lib/integrations/p24/sign";
import type { WebhookRequest } from "@/lib/payments/types";

// In-memory Przelewy24 REST API serving the fixtures in tests/fixtures/p24. It keeps the
// transactions it registered and the refunds it accepted, like the sandbox, and refuses a
// repeated refund request the way the sandbox does.

const fixtureDir = fileURLToPath(new URL("../../fixtures/p24/", import.meta.url));

export function p24Fixture<T = Record<string, unknown>>(name: string): T {
  return JSON.parse(readFileSync(`${fixtureDir}${name}.json`, "utf8")) as T;
}

export const p24FakeConfig: P24Config = {
  sandbox: true,
  merchantId: 100000,
  posId: 100000,
  crc: "unit-test-crc-key",
  apiKey: "unit-test-api-key",
  baseUrl: "https://sandbox.przelewy24.pl",
};

// Shared by every fake: P24 order ids are unique, and the WebhookEvent ids built from them must
// not repeat between tests that use separate fakes.
let nextP24OrderId = 300_000_001;

export const p24RefundNotifyUrl = "http://localhost:3000/api/webhooks/payments/p24";

// P24 transaction status: 0 not paid, 1 paid but not verified by the shop, 2 verified.
type Transaction = { orderId: number; amount: number; status: 0 | 1 | 2 };
type StoredRefund = { requestId: string; status: number; amount: number };
type Recorded = { method: string; path: string; headers: Headers; body: unknown };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function createP24Fake(config: P24Config = p24FakeConfig) {
  const transactions = new Map<string, Transaction>();
  const refunds = new Map<number, StoredRefund[]>();
  const requests: Recorded[] = [];
  let verifyAnswer: "success" | "error" = "success";

  // Answers from the fixtures, with ids of this fake's own transactions.
  async function handle(method: string, path: string, body: Record<string, unknown>) {
    if (method === "POST" && path === "/api/v1/transaction/register") {
      const sessionId = String(body.sessionId);
      transactions.set(sessionId, {
        orderId: nextP24OrderId++,
        amount: Number(body.amount),
        status: 0,
      });
      return json(p24Fixture("register"));
    }
    if (method === "PUT" && path === "/api/v1/transaction/verify") {
      if (verifyAnswer === "error") {
        return json({ error: "Invalid input data", code: 400 }, 400);
      }
      const verified = transactions.get(String(body.sessionId));
      if (verified && verified.status === 1) verified.status = 2;
      return json(p24Fixture("verify-success"));
    }
    const bySession = /^\/api\/v1\/transaction\/by\/sessionId\/(.+)$/.exec(path);
    if (method === "GET" && bySession) {
      const sessionId = decodeURIComponent(bySession[1]!);
      const transaction = transactions.get(sessionId);
      if (!transaction) {
        return json({ error: "Transaction not found", code: 404 }, 404);
      }
      const recorded = p24Fixture<{ data: Record<string, unknown> }>("transaction-paid");
      return json({
        ...recorded,
        data: {
          ...recorded.data,
          orderId: transaction.orderId,
          sessionId,
          amount: transaction.amount,
          status: transaction.status,
        },
      });
    }
    if (method === "POST" && path === "/api/v1/transaction/refund") {
      const [item] = body.refunds as { orderId: number; amount: number }[];
      const ids = [String(body.requestId), String(body.refundsUuid)];
      // Recorded on the sandbox: a repeated requestId or refundsUuid is refused.
      if ([...refunds.values()].flat().some((refund) => ids.includes(refund.requestId))) {
        return json(p24Fixture("refund-already-exists"), 400);
      }
      const list = refunds.get(item!.orderId) ?? [];
      const transaction = [...transactions.values()].find(
        ({ orderId }) => orderId === item!.orderId,
      );
      const refunded = list.reduce((sum, refund) => sum + refund.amount, 0);
      if (!transaction || refunded + item!.amount > transaction.amount) {
        return json(p24Fixture("refund-conflict"), 409);
      }
      list.push({ requestId: String(body.requestId), status: 2, amount: item!.amount });
      refunds.set(item!.orderId, list);
      return json(p24Fixture("refund-accepted"), 201);
    }
    return json({ error: "Not found", code: 404 }, 404);
  }

  const fetchFn = async (input: URL | string, init?: RequestInit) => {
    const url = new URL(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    requests.push({ method, path: url.pathname, headers: new Headers(init?.headers), body });
    return handle(method, url.pathname, body);
  };

  return {
    fetchFn,
    requests,
    transactions,
    refunds,
    setVerifyAnswer(answer: "success" | "error") {
      verifyAnswer = answer;
    },
    // The sandbox page marks the transaction paid (status 1 until the shop verifies it); the
    // fake does it directly.
    markPaid(sessionId: string, amount?: number): Transaction {
      const existing = transactions.get(sessionId);
      const transaction = existing ?? { orderId: nextP24OrderId++, amount: amount ?? 0, status: 1 };
      if (transaction.status === 0) transaction.status = 1;
      if (amount !== undefined) transaction.amount = amount;
      transactions.set(sessionId, transaction);
      return transaction;
    },
    provider() {
      return createP24PaymentProvider({
        config,
        client: createP24Client({ config, fetchFn }),
        refundNotifyUrl: p24RefundNotifyUrl,
      });
    },
  };
}

export type P24Fake = ReturnType<typeof createP24Fake>;

// The recorded notification body with this test's values, signed with the test CRC key.
export function signedP24Notification(
  overrides: Partial<P24TransactionFields>,
  config: P24Config = p24FakeConfig,
): WebhookRequest {
  const fields: P24TransactionFields = {
    ...p24Fixture<P24TransactionFields>("notification"),
    merchantId: config.merchantId,
    posId: config.posId,
    ...overrides,
  };
  const body = { ...fields, sign: notificationSign(fields, config.crc) };
  return {
    headers: new Headers({ "content-type": "application/json" }),
    rawBody: JSON.stringify(body),
  };
}

export function signedP24RefundNotification(
  overrides: Partial<P24RefundFields & { requestId: string }>,
  config: P24Config = p24FakeConfig,
): WebhookRequest {
  const recorded = p24Fixture<P24RefundFields & { requestId: string; timestamp: number }>(
    "refund-notification",
  );
  const fields = { ...recorded, merchantId: config.merchantId, ...overrides };
  const body = { ...fields, sign: refundNotificationSign(fields, config.crc) };
  return {
    headers: new Headers({ "content-type": "application/json" }),
    rawBody: JSON.stringify(body),
  };
}

export function withoutP24Sign(request: WebhookRequest): WebhookRequest {
  const body = JSON.parse(request.rawBody) as Record<string, unknown>;
  delete body.sign;
  return { ...request, rawBody: JSON.stringify(body) };
}
