import { createHash, timingSafeEqual } from "node:crypto";

// Przelewy24 checksums (REST docs, "Calculating Sign"): SHA-384 in hex of a JSON object whose
// keys come in a fixed order and end with the CRC key. JSON.stringify keeps insertion order and
// escapes neither slashes nor Unicode, which matches the PHP flags the docs ask for
// (JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).

function sign(fields: Record<string, string | number>, crc: string): string {
  return createHash("sha384")
    .update(JSON.stringify({ ...fields, crc }))
    .digest("hex");
}

export function registerSign(
  fields: { sessionId: string; merchantId: number; amount: number; currency: string },
  crc: string,
): string {
  const { sessionId, merchantId, amount, currency } = fields;
  return sign({ sessionId, merchantId, amount, currency }, crc);
}

export type P24TransactionFields = {
  merchantId: number;
  posId: number;
  sessionId: string;
  amount: number;
  originAmount: number;
  currency: string;
  orderId: number;
  methodId: number;
  statement: string;
};

export function notificationSign(fields: P24TransactionFields, crc: string): string {
  const { merchantId, posId, sessionId, amount, originAmount, currency, orderId } = fields;
  const { methodId, statement } = fields;
  return sign(
    { merchantId, posId, sessionId, amount, originAmount, currency, orderId, methodId, statement },
    crc,
  );
}

export function verifySign(
  fields: { sessionId: string; orderId: number; amount: number; currency: string },
  crc: string,
): string {
  const { sessionId, orderId, amount, currency } = fields;
  return sign({ sessionId, orderId, amount, currency }, crc);
}

export type P24RefundFields = {
  orderId: number;
  sessionId: string;
  refundsUuid: string;
  merchantId: number;
  amount: number;
  currency: string;
  status: number;
};

export function refundNotificationSign(fields: P24RefundFields, crc: string): string {
  const { orderId, sessionId, refundsUuid, merchantId, amount, currency, status } = fields;
  return sign({ orderId, sessionId, refundsUuid, merchantId, amount, currency, status }, crc);
}

export function isSignEqual(received: string, expected: string): boolean {
  const a = Buffer.from(received, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
