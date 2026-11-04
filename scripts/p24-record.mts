// Records Przelewy24 sandbox responses for the contract tests: npm run p24:record
// Sandbox only. It registers one test transaction (no money moves in the sandbox) and tries to
// read it back. With a session id of a paid sandbox transaction (npm run p24:record --
// <sessionId>) it also records the paid state. GET /refund/by/orderId answers 401 on the sandbox
// account, so refunds are not read back. Each response is cut down to the fields the module reads, so no e-mail or name ends
// up in the repository.
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { P24ApiError, createP24Client } from "../src/lib/integrations/p24/client";
import { requireP24Config } from "../src/lib/integrations/p24/config";
import { newP24SessionId } from "../src/lib/integrations/p24/payments";
import { registerSign } from "../src/lib/integrations/p24/sign";

const config = requireP24Config();
if (!config.sandbox) {
  console.error("Recording runs on the sandbox only.");
  process.exit(1);
}
const client = createP24Client({ config });
const dir = "tests/fixtures/p24";
mkdirSync(dir, { recursive: true });

function save(name: string, value: unknown) {
  writeFileSync(`${dir}/${name}.json`, `${JSON.stringify(value, null, 2)}\n`);
  console.log(`recorded ${name}`);
}

async function call(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  try {
    return { status: 200, body: await client.json(method, path, body) };
  } catch (error) {
    if (error instanceof P24ApiError) return { status: error.status, body: error.body };
    throw error;
  }
}

type Transaction = {
  data: { orderId: number; sessionId: string; status: number; amount: number; currency: string };
};

function transactionFields(body: unknown) {
  const { orderId, sessionId, status, amount, currency } = (body as Transaction).data;
  return { data: { orderId, sessionId, status, amount, currency }, responseCode: 0 };
}

const access = await call("GET", "/testAccess");
save("test-access", access.body);
if (access.status !== 200) {
  console.error(`testAccess answered HTTP ${access.status}; check P24_POS_ID and P24_API_KEY.`);
  process.exit(1);
}

const sessionId = newP24SessionId(1001);
const amount = 100;
const register = await call("POST", "/transaction/register", {
  merchantId: config.merchantId,
  posId: config.posId,
  sessionId,
  amount,
  currency: "PLN",
  description: "Zamówienie 1001",
  email: "sandbox-record@example.com",
  country: "PL",
  language: "pl",
  urlReturn: "http://localhost:3000/",
  urlStatus: "http://localhost:3000/api/webhooks/payments/p24",
  timeLimit: 30,
  sign: registerSign(
    { sessionId, merchantId: config.merchantId, amount, currency: "PLN" },
    config.crc,
  ),
});
if (register.status !== 200) {
  save("register-error", register.body);
  process.exit(1);
}
// The token opens the sandbox payment page of this transaction; a fixed value is enough.
save("register", { data: { token: "RECORDED-SANDBOX-TOKEN" }, responseCode: 0 });

// The sandbox finds a transaction by session id only after the customer started paying.
const unpaid = await call("GET", `/transaction/by/sessionId/${encodeURIComponent(sessionId)}`);
save(`transaction-unpaid-http-${unpaid.status}`, unpaid.body);

const paidSessionId = process.argv[2];
if (paidSessionId) {
  const paid = await call("GET", `/transaction/by/sessionId/${encodeURIComponent(paidSessionId)}`);
  save("transaction-paid", transactionFields(paid.body));
}
