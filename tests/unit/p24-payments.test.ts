import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PaymentMethod } from "@/generated/prisma/enums";
import { findProductionConfigProblems } from "@/lib/env-check";
import { createP24Client, P24ApiError } from "@/lib/integrations/p24/client";
import { readP24Config } from "@/lib/integrations/p24/config";
import {
  createP24PaymentProvider,
  p24TimeLimitMinutes,
  refundTitle,
} from "@/lib/integrations/p24/payments";
import { registerSign, verifySign } from "@/lib/integrations/p24/sign";
import { getPaymentProviderById } from "@/lib/payments/registry";
import {
  contractRegistration,
  describePaymentProviderContract,
} from "./contracts/payment-provider.contract";
import {
  createP24Fake,
  p24FakeConfig,
  p24RefundNotifyUrl,
  signedP24Notification,
  signedP24RefundNotification,
  withoutP24Sign,
} from "./helpers/p24-fake";

const sha384 = (text: string) => createHash("sha384").update(text).digest("hex");

{
  const fake = createP24Fake();
  // The contract refunds a payment it calls "ext_contract".
  fake.markPaid("ext_contract", 12_345);
  describePaymentProviderContract("p24", {
    create: () => fake.provider(),
    paymentWebhook: ({ externalId, amountGross, status }) =>
      // P24 notifies successful payments only.
      status === "succeeded"
        ? signedP24Notification({
            sessionId: externalId,
            amount: amountGross,
            originAmount: amountGross,
          })
        : null,
    unsigned: withoutP24Sign,
  });
}

describe("Przelewy24 signatures", () => {
  // The JSON strings are the examples from the REST docs ("Calculating Sign").
  it("signs a registration like the documented example", () => {
    expect(
      registerSign(
        { sessionId: "sessionId", merchantId: 999999, amount: 1000, currency: "PLN" },
        "crc",
      ),
    ).toBe(
      sha384(
        '{"sessionId":"sessionId","merchantId":999999,"amount":1000,"currency":"PLN","crc":"crc"}',
      ),
    );
  });

  it("signs a verification like the documented example", () => {
    expect(
      verifySign({ sessionId: "sessionId", orderId: 999999, amount: 1000, currency: "PLN" }, "crc"),
    ).toBe(
      sha384(
        '{"sessionId":"sessionId","orderId":999999,"amount":1000,"currency":"PLN","crc":"crc"}',
      ),
    );
  });

  it("keeps slashes and Polish letters unescaped, as the PHP flags in the docs do", () => {
    expect(
      registerSign({ sessionId: "1001/zażółć", merchantId: 1, amount: 1, currency: "PLN" }, "c"),
    ).toBe(
      sha384('{"sessionId":"1001/zażółć","merchantId":1,"amount":1,"currency":"PLN","crc":"c"}'),
    );
  });
});

describe("Przelewy24 registerPayment", () => {
  it("registers without the customer's name and redirects to the sandbox payment page", async () => {
    const fake = createP24Fake();
    const result = await fake.provider().registerPayment(contractRegistration);

    expect(result).toEqual({
      kind: "redirect",
      externalId: expect.stringMatching(/^1001-[\w-]{16}$/),
      redirectUrl: "https://sandbox.przelewy24.pl/trnRequest/RECORDED-SANDBOX-TOKEN",
    });
    const [request] = fake.requests;
    expect(request).toMatchObject({ method: "POST", path: "/api/v1/transaction/register" });
    expect(request!.headers.get("authorization")).toBe(
      `Basic ${Buffer.from("100000:unit-test-api-key").toString("base64")}`,
    );
    const body = request!.body as Record<string, unknown>;
    expect(body).toMatchObject({
      merchantId: 100000,
      posId: 100000,
      amount: 12_345,
      currency: "PLN",
      description: "Zamówienie 1001",
      email: "jan.kowalski@example.com",
      country: "PL",
      language: "pl",
      urlReturn: contractRegistration.returnUrl,
      urlStatus: contractRegistration.notifyUrl,
      timeLimit: p24TimeLimitMinutes,
      encoding: "UTF-8",
    });
    expect(body).not.toHaveProperty("client");
    expect(JSON.stringify(body)).not.toContain("Kowalski");
    expect(body.sign).toBe(
      registerSign(
        { sessionId: String(body.sessionId), merchantId: 100000, amount: 12_345, currency: "PLN" },
        p24FakeConfig.crc,
      ),
    );
  });

  it("offers online payments only until BLIK level 0 is confirmed", async () => {
    const provider = createP24Fake().provider();
    expect(provider.supportedMethods).toEqual([PaymentMethod.ONLINE]);
    await expect(
      provider.registerPayment({
        ...contractRegistration,
        method: PaymentMethod.BLIK,
        blikCode: "777123",
      }),
    ).resolves.toEqual({ kind: "failed", reason: "provider_error" });
  });

  it.each([
    [{ error: "Invalid input data", code: 400 }, "Przelewy24 API HTTP 400 (Invalid input data)"],
    [{ error: "Incorrect email jan.kowalski@example.com", code: 400 }, "Przelewy24 API HTTP 400"],
    ["<html>Bad gateway</html>", "Przelewy24 API HTTP 400"],
  ])("throws an API error without the values that were sent (%j)", async (answer, message) => {
    const client = createP24Client({
      config: p24FakeConfig,
      fetchFn: async () =>
        new Response(typeof answer === "string" ? answer : JSON.stringify(answer), { status: 400 }),
    });
    const provider = createP24PaymentProvider({
      config: p24FakeConfig,
      client,
      refundNotifyUrl: "",
    });
    const error = await provider.registerPayment(contractRegistration).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(P24ApiError);
    expect((error as Error).message).toBe(message);
  });
});

describe("Przelewy24 verifyWebhook", () => {
  it("confirms the transaction with transaction/verify before reporting the payment", async () => {
    const fake = createP24Fake();
    const result = await fake.provider().verifyWebhook(
      signedP24Notification({
        sessionId: "1001-abc",
        orderId: 300000123,
        amount: 12_345,
        originAmount: 12_345,
      }),
    );

    expect(result).toEqual({
      kind: "payment",
      eventId: "payment:300000123",
      externalId: "1001-abc",
      status: "succeeded",
      amountGross: 12_345,
      currency: "PLN",
    });
    const verify = fake.requests.find(({ path }) => path === "/api/v1/transaction/verify");
    expect(verify?.method).toBe("PUT");
    expect(verify?.body).toEqual({
      merchantId: 100000,
      posId: 100000,
      sessionId: "1001-abc",
      amount: 12_345,
      currency: "PLN",
      orderId: 300000123,
      sign: verifySign(
        { sessionId: "1001-abc", orderId: 300000123, amount: 12_345, currency: "PLN" },
        p24FakeConfig.crc,
      ),
    });
  });

  it("throws when P24 does not confirm, so the route answers 500 and P24 tries again", async () => {
    const fake = createP24Fake();
    fake.setVerifyAnswer("error");
    await expect(fake.provider().verifyWebhook(signedP24Notification({}))).rejects.toBeInstanceOf(
      P24ApiError,
    );
  });

  it("rejects a notification for another merchant or point of sale without calling P24", async () => {
    const fake = createP24Fake();
    const other = { ...p24FakeConfig, merchantId: 200000, posId: 200000 };
    await expect(fake.provider().verifyWebhook(signedP24Notification({}, other))).resolves.toEqual({
      kind: "invalid",
    });
    await expect(
      fake.provider().verifyWebhook(signedP24Notification({ posId: 200000 })),
    ).resolves.toEqual({ kind: "invalid" });
    expect(fake.requests).toHaveLength(0);
  });

  it("rejects a notification signed with another CRC key and anything that is not JSON", async () => {
    const fake = createP24Fake();
    await expect(
      fake.provider().verifyWebhook(signedP24Notification({}, { ...p24FakeConfig, crc: "other" })),
    ).resolves.toEqual({ kind: "invalid" });
    await expect(
      fake.provider().verifyWebhook({ headers: new Headers(), rawBody: "merchantId=100000" }),
    ).resolves.toEqual({ kind: "invalid" });
    expect(fake.requests).toHaveLength(0);
  });

  it.each([
    [0, "succeeded"],
    [1, "failed"],
  ] as const)("reads a signed refund notification with status %s", async (status, expected) => {
    const result = await createP24Fake()
      .provider()
      .verifyWebhook(signedP24RefundNotification({ status }));
    expect(result).toEqual({
      kind: "refund",
      eventId: `refund:refund_1:${status}`,
      externalRefundId: "refund_1",
      status: expected,
    });
  });

  it("rejects a refund notification with a changed amount", async () => {
    const request = signedP24RefundNotification({});
    const rawBody = request.rawBody.replace('"amount":100', '"amount":50000');
    await expect(
      createP24Fake()
        .provider()
        .verifyWebhook({ ...request, rawBody }),
    ).resolves.toEqual({ kind: "invalid" });
  });
});

describe("Przelewy24 getPaymentStatus", () => {
  async function registered(fake: ReturnType<typeof createP24Fake>) {
    const result = await fake.provider().registerPayment(contractRegistration);
    if (result.kind !== "redirect") throw new Error("Expected a redirect");
    return result.externalId;
  }
  const verifyCalls = (fake: ReturnType<typeof createP24Fake>) =>
    fake.requests.filter(({ path }) => path === "/api/v1/transaction/verify");

  it("reports a session P24 does not know yet as not paid", async () => {
    const fake = createP24Fake();
    await expect(fake.provider().getPaymentStatus!("1001-unknown")).resolves.toEqual({
      kind: "not_paid",
    });
    expect(verifyCalls(fake)).toHaveLength(0);
  });

  it("reports a registered but unpaid transaction as not paid without verifying it", async () => {
    const fake = createP24Fake();
    const sessionId = await registered(fake);
    await expect(fake.provider().getPaymentStatus!(sessionId)).resolves.toEqual({
      kind: "not_paid",
    });
    expect(verifyCalls(fake)).toHaveLength(0);
  });

  it("verifies a paid transaction whose notification was lost and reports it paid", async () => {
    const fake = createP24Fake();
    const sessionId = await registered(fake);
    const { orderId } = fake.markPaid(sessionId);

    await expect(fake.provider().getPaymentStatus!(sessionId)).resolves.toEqual({
      kind: "paid",
      // Same id as the notification would carry, so both paths share one WebhookEvent.
      eventId: `payment:${orderId}`,
      amountGross: contractRegistration.amountGross,
      currency: "PLN",
    });
    expect(verifyCalls(fake)).toHaveLength(1);
    expect(fake.transactions.get(sessionId)?.status).toBe(2);
    // An already verified one is verified again, which P24 accepts (checked on the sandbox).
    await expect(fake.provider().getPaymentStatus!(sessionId)).resolves.toMatchObject({
      kind: "paid",
    });
  });

  it("throws when P24 does not confirm the transaction, so nothing is marked paid", async () => {
    const fake = createP24Fake();
    const sessionId = await registered(fake);
    fake.markPaid(sessionId);
    fake.setVerifyAnswer("error");
    await expect(fake.provider().getPaymentStatus!(sessionId)).rejects.toBeInstanceOf(P24ApiError);
  });
});

describe("Przelewy24 refund", () => {
  async function paidSession(fake: ReturnType<typeof createP24Fake>, amount = 12_345) {
    const registered = await fake.provider().registerPayment({
      ...contractRegistration,
      amountGross: amount,
    });
    if (registered.kind !== "redirect") throw new Error("Expected a redirect");
    fake.markPaid(registered.externalId);
    return registered.externalId;
  }

  it("asks P24 for the refund with our refund id and the order number in the title", async () => {
    const fake = createP24Fake();
    const sessionId = await paidSession(fake);
    const result = await fake.provider().refund({
      paymentExternalId: sessionId,
      refundId: "ckrefund0000000000000001",
      amountGross: 500,
    });

    expect(result).toEqual({ externalRefundId: "ckrefund0000000000000001", status: "pending" });
    const request = fake.requests.find(({ path }) => path === "/api/v1/transaction/refund");
    const { orderId } = fake.transactions.get(sessionId)!;
    expect(request?.body).toEqual({
      requestId: "ckrefund0000000000000001",
      refundsUuid: "ckrefund0000000000000001",
      urlStatus: p24RefundNotifyUrl,
      refunds: [{ orderId, sessionId, amount: 500, description: "Zwrot zamówienia 1001" }],
    });
  });

  it("treats a refund P24 already has as pending, so a retry never refunds twice", async () => {
    const fake = createP24Fake();
    const sessionId = await paidSession(fake);
    const input = { paymentExternalId: sessionId, refundId: "refund_twice", amountGross: 700 };
    await fake.provider().refund(input);

    await expect(fake.provider().refund(input)).resolves.toEqual({
      externalRefundId: "refund_twice",
      status: "pending",
    });
    const { orderId } = fake.transactions.get(sessionId)!;
    expect(fake.refunds.get(orderId)).toHaveLength(1);
  });

  it("reports a refund P24 refuses (above what is left) as failed", async () => {
    const fake = createP24Fake();
    const sessionId = await paidSession(fake, 1_000);
    await expect(
      fake
        .provider()
        .refund({ paymentExternalId: sessionId, refundId: "too_much", amountGross: 1_001 }),
    ).resolves.toEqual({ externalRefundId: "too_much", status: "failed" });
  });

  it("refuses ids P24 cannot store and amounts that are not whole grosze", async () => {
    const provider = createP24Fake().provider();
    await expect(
      provider.refund({ paymentExternalId: "x", refundId: "r".repeat(36), amountGross: 1 }),
    ).rejects.toThrow(/35 characters/);
    await expect(
      provider.refund({ paymentExternalId: "x", refundId: "r", amountGross: 0.5 }),
    ).rejects.toThrow(/grosze/);
  });

  it("keeps the refund title within 35 characters", () => {
    expect(refundTitle("1001-abc")).toBe("Zwrot zamówienia 1001");
    expect(refundTitle("no-number")).toBe("Zwrot zamówienia");
    expect(refundTitle(`${"9".repeat(40)}-abc`).length).toBe(35);
  });
});

describe("Przelewy24 configuration", () => {
  const keys = {
    P24_MERCHANT_ID: "100000",
    P24_POS_ID: "100000",
    P24_CRC: "crc",
    P24_API_KEY: "key",
  };

  it("uses the sandbox unless P24_SANDBOX is false", () => {
    expect(readP24Config(keys)?.baseUrl).toBe("https://sandbox.przelewy24.pl");
    expect(readP24Config({ ...keys, P24_SANDBOX: "true" })?.sandbox).toBe(true);
    expect(readP24Config({ ...keys, P24_SANDBOX: "false" })?.baseUrl).toBe(
      "https://secure.przelewy24.pl",
    );
  });

  it("needs every key and numeric IDs", () => {
    expect(readP24Config({ ...keys, P24_CRC: " " })).toBeNull();
    expect(readP24Config({ ...keys, P24_POS_ID: "12a" })).toBeNull();
    expect(getPaymentProviderById("p24", { ...keys, P24_API_KEY: "" })).toBeNull();
    expect(getPaymentProviderById("p24", keys)?.id).toBe("p24");
  });

  it("stops a production server with PAYMENT_PROVIDER=p24 and missing keys", () => {
    const problems = findProductionConfigProblems({
      NODE_ENV: "production",
      PAYMENT_PROVIDER: "p24",
      P24_MERCHANT_ID: "abc",
      P24_POS_ID: "100000",
      P24_CRC: "crc",
    });
    expect(problems).toContain("P24_API_KEY must be set for PAYMENT_PROVIDER=p24");
    expect(
      findProductionConfigProblems({
        NODE_ENV: "production",
        PAYMENT_PROVIDER: "p24",
        ...keys,
        P24_POS_ID: "x",
      }),
    ).toContain("P24_MERCHANT_ID and P24_POS_ID must be positive numbers");
  });
});
