import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  ...cache,
  revalidatePath: vi.fn(),
}));

import { PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import {
  connectFurgonetka,
  testIntegration,
  updateSender,
  updateShippingSettings,
} from "@/lib/admin/shipping-actions";
import { getSenderForm, getShippingForm } from "@/lib/admin/shipping-settings";
import * as passwordCheck from "@/lib/auth/password-check";
import { createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { fetchDeliveryNotice } from "@/lib/catalog/queries";
import { loadCheckoutView } from "@/lib/checkout/checkout-view";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { verifyOAuthState } from "@/lib/integrations/oauth-state";
import { createDbTokenStore } from "@/lib/integrations/token-store";
import { createOrder } from "@/lib/orders/create-order";
import { bankTransferDetailsKey } from "@/lib/payments/bank-transfer";
import { paymentSwitchesKey } from "@/lib/payments/payment-methods";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { lockSettingsForChange, writeSetting } from "@/lib/settings/store-settings";
import {
  dispatchTimeKey,
  freeShippingThresholdKey,
  shippingDispatchKey,
  shippingSenderKey,
} from "@/lib/shipping/settings";
import { checkoutSchema } from "@/lib/validation/checkout";
import type { SenderFormInput, ShippingFormInput } from "@/lib/validation/shipping-form";
import { senderInput, shippingInput, shippingMethodInput } from "../helpers/shipping-form";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { removeOrders } from "./helpers/orders";

// Stage 12b-1. The settings belong to the whole test database, so they are put back at the end.

const prefix = "admin-shipping-test";
const domain = "admin-shipping.example.com";
const email = `klient@${domain}`;
const ip = "203.0.113.83";
const settingKeys = [
  bankTransferDetailsKey,
  dispatchTimeKey,
  freeShippingThresholdKey,
  paymentSwitchesKey,
  shippingDispatchKey,
  shippingSenderKey,
];

let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
let productId: string;
let bankAccount: object;
let restore: () => Promise<void>;
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};
const refused = (error: string) => ({ ok: false, error });

async function rememberSettings() {
  const settings = await db.storeSetting.findMany({ where: { key: { in: settingKeys } } });
  const methods = await db.shippingMethod.findMany();
  return async () => {
    await db.$transaction([
      db.storeSetting.deleteMany({ where: { key: { in: settingKeys } } }),
      db.storeSetting.createMany({
        data: settings.map(({ key, value }) => ({ key, value: value as object })),
      }),
      db.shippingMethod.deleteMany(),
      db.shippingMethod.createMany({ data: methods }),
    ]);
  };
}

async function removeFixtures() {
  const hmac = emailHmac(email);
  await db.consent.deleteMany({ where: { emailHmac: hmac } });
  await removeOrders(hmac);
  const inTest = { slug: { startsWith: prefix } };
  await db.cart.deleteMany({ where: { items: { some: { product: inTest } } } });
  await db.priceHistory.deleteMany({ where: { product: inTest } });
  await db.product.deleteMany({ where: inTest });
  await db.category.deleteMany({ where: inTest });
}

beforeAll(async () => {
  restore = await rememberSettings();
  bankAccount = (
    await db.storeSetting.findUniqueOrThrow({ where: { key: bankTransferDetailsKey } })
  ).value as object;
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  await removeUsers(`@${domain}`);
  await removeFixtures();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();

  const category = await db.category.create({ data: { slug: prefix, name: "Test" } });
  const publishedAt = new Date(Date.now() - 86_400_000);
  const product = await db.product.create({
    data: {
      slug: prefix,
      sku: prefix,
      name: "Uchwyt",
      description: "Opis.",
      priceGross: 5000,
      categoryId: category.id,
      status: "ACTIVE",
      publishedAt,
    },
  });
  productId = product.id;
  await rebuildPriceTimeline(productId, publishedAt);
});

afterAll(async () => {
  await restore();
  await removeFixtures();
  await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await removeUsers(`@${domain}`);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(mailer, "send").mockResolvedValue(undefined);
  cache.updateTag.mockClear();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await db.storeSetting.upsert({
    where: { key: bankTransferDetailsKey },
    update: { value: bankAccount },
    create: { key: bankTransferDetailsKey, value: bankAccount },
  });
  actAs(admin.cookie);
  expect(await save(shippingInput())).toMatchObject({ ok: true });
  cache.updateTag.mockClear();
});

const save = async (shipping: ShippingFormInput) =>
  updateShippingSettings({ version: (await getShippingForm()).version, shipping });
const saveSenderForm = async (sender: SenderFormInput) =>
  updateSender({ version: (await getSenderForm()).version, sender });

async function makeCart(quantity = 1) {
  const { id } = await db.cart.create({
    data: {
      tokenHash: hashCartToken(createCartToken()),
      expiresAt: new Date(Date.now() + 86_400_000),
      items: { create: [{ productId, quantity }] },
    },
  });
  return id;
}

const place = (
  cartId: string,
  method: PaymentMethod = PaymentMethod.BANK_TRANSFER,
  shipping: object = { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
) =>
  createOrder({
    data: checkoutSchema.parse({
      contact: { name: "Jan Testowy", email, phone: "600100200" },
      shipping,
      payment: { method },
      invoice: { wantsInvoice: false },
      consents: { terms: true, privacy: true },
    }),
    cartId,
    userId: null,
  });

const lastAudit = (action: string) =>
  db.auditLog.findFirst({
    where: { actorId: admin.userId, action },
    orderBy: { createdAt: "desc" },
  });

describe("access", () => {
  it.each([
    ["nobody", () => undefined],
    ["a customer", () => customer.cookie],
    ["an admin without 2FA", () => adminWithout2fa.cookie],
  ])("refuses %s", async (_, cookie) => {
    const before = await getShippingForm();
    const sender = await getSenderForm();
    actAs(cookie());
    const answers = await Promise.all([
      updateShippingSettings({ version: before.version, shipping: shippingInput() }),
      updateSender({ version: sender.version, sender: senderInput() }),
      testIntegration({ integration: "smtp" }),
      connectFurgonetka({}),
    ]);
    for (const answer of answers) expect(answer).toEqual(refused("unauthorized"));
    expect(await getShippingForm()).toEqual(before);
    expect(await getSenderForm()).toEqual(sender);
  });
});

describe("delivery and payments", () => {
  it("saves everything, refreshes the shop and writes the change down", async () => {
    const [locker, courier, dpd] = shippingInput().methods;
    const shipping = shippingInput({
      methods: [
        { ...courier!, price: "21,50", vatRate: "8", description: "Dzwoni przed dostawą" },
        locker!,
        { ...dpd!, active: false },
      ],
      freeShippingThreshold: "150",
      dispatchTime: "2 dni",
    });
    const result = await save(shipping);
    expect(result.ok).toBe(true);
    expect(cache.updateTag).toHaveBeenCalled();

    const form = await getShippingForm();
    expect(form.values).toEqual({ ...shipping, freeShippingThreshold: "150,00" });
    expect(result).toMatchObject({ data: { version: form.version } });
    expect(await fetchDeliveryNotice()).toEqual({
      freeShippingThresholdGross: 15000,
      dispatchTime: "2 dni",
    });
    const { shippingOptions } = await loadCheckoutView(await makeCart());
    expect(shippingOptions.map(({ carrier, priceGross }) => [carrier, priceGross])).toEqual([
      [ShippingCarrier.INPOST_COURIER, 2150],
      [ShippingCarrier.INPOST_LOCKER, 1599],
    ]);

    const entry = await lastAudit("shipping_settings.update");
    expect(entry).toMatchObject({
      before: { dispatchTime: "24–48 h", freeShippingThresholdGross: 20000 },
      after: { dispatchTime: "2 dni", freeShippingThresholdGross: 15000 },
    });
  });

  it("forgets what was left empty", async () => {
    expect(
      await save(
        shippingInput({
          methods: [
            ...shippingInput().methods.slice(0, 2),
            shippingMethodInput({ carrier: ShippingCarrier.DPD, price: "", active: false }),
          ],
          freeShippingThreshold: "",
          dispatchTime: "",
        }),
      ),
    ).toMatchObject({ ok: true });
    expect(await fetchDeliveryNotice()).toEqual({
      freeShippingThresholdGross: null,
      dispatchTime: null,
    });
    expect(await db.shippingMethod.count({ where: { carrier: ShippingCarrier.DPD } })).toBe(0);
    // Still offered in the form, so it can be set up later.
    expect((await getShippingForm()).values.methods[2]).toMatchObject({
      carrier: ShippingCarrier.DPD,
      price: "",
      active: false,
    });
  });

  it("does not overwrite a save from another tab", async () => {
    const { version } = await getShippingForm();
    const first = shippingInput({ dispatchTime: "1 dzień" });
    const second = shippingInput({ dispatchTime: "9 dni" });
    const answers = await Promise.all([
      updateShippingSettings({ version, shipping: first }),
      updateShippingSettings({ version, shipping: second }),
    ]);
    expect(answers.filter(({ ok }) => ok)).toHaveLength(1);
    expect(answers).toContainEqual(refused("settings_changed"));
    const saved = answers[0]!.ok ? "1 dzień" : "9 dni";
    expect((await getShippingForm()).values.dispatchTime).toBe(saved);
  });

  it("refuses what the form would never send", async () => {
    const { version } = await getShippingForm();
    const [method, ...others] = shippingInput().methods;
    const bad = shippingInput({ methods: [{ ...method!, price: "-5" }, ...others] });
    expect(await updateShippingSettings({ version, shipping: bad })).toEqual(
      refused("invalid_input"),
    );
    expect(await updateShippingSettings({ shipping: shippingInput() })).toEqual(
      refused("invalid_input"),
    );
  });
});

describe("checkout after a change", () => {
  const without = (method: PaymentMethod) =>
    shippingInput({ payments: { ...shippingInput().payments, [method]: false } });

  it("neither offers nor accepts a payment method that is off", async () => {
    const cartId = await makeCart();
    await save(without(PaymentMethod.BANK_TRANSFER));
    expect((await loadCheckoutView(cartId)).paymentMethods).toEqual(["BLIK", "ONLINE"]);
    expect(await place(cartId)).toMatchObject(refused("payment_unavailable"));
    await save(without(PaymentMethod.ONLINE));
    expect(await place(cartId, PaymentMethod.ONLINE)).toMatchObject(refused("payment_unavailable"));
    // The refusal left the cart as it was.
    expect(await place(cartId)).toMatchObject({ ok: true });
  });

  it("has no bank transfer without an account that adds up", async () => {
    const cartId = await makeCart();
    const where = { key: bankTransferDetailsKey };
    await db.storeSetting.update({
      where,
      data: { value: { ...bankAccount, accountNumber: "PL00 0000 0000 0000 0000 0000 0000" } },
    });
    expect((await getShippingForm()).hasBankAccount).toBe(false);
    expect((await loadCheckoutView(cartId)).paymentMethods).toEqual(["BLIK", "ONLINE"]);
    expect(await place(cartId)).toMatchObject(refused("payment_unavailable"));
    await db.storeSetting.delete({ where });
    expect(await place(cartId)).toMatchObject(refused("payment_unavailable"));
  });

  it("does not accept a delivery method that is off", async () => {
    const cartId = await makeCart();
    const [locker, ...others] = shippingInput().methods;
    await save(shippingInput({ methods: [{ ...locker!, active: false }, ...others] }));
    expect(await place(cartId)).toMatchObject(refused("shipping_unavailable"));
  });

  it("charges the new price and leaves earlier orders alone", async () => {
    const before = await place(await makeCart());
    if (!before.ok) throw new Error(before.error);
    const [locker, ...others] = shippingInput().methods;
    await save(shippingInput({ methods: [{ ...locker!, name: "Nowa", price: "30" }, ...others] }));
    const after = await place(await makeCart());
    if (!after.ok) throw new Error(after.error);
    const read = (id: string) => db.order.findUniqueOrThrow({ where: { id } });
    expect(await read(before.order.id)).toMatchObject({
      shippingGross: 1599,
      shippingName: "InPost Paczkomat",
      totalGross: 6599,
    });
    expect(await read(after.order.id)).toMatchObject({
      shippingGross: 3000,
      shippingName: "Nowa",
      totalGross: 8000,
    });
  });

  it("makes an order wait for a change that is being saved", async () => {
    const cartId = await makeCart();
    let order: ReturnType<typeof place> | undefined;
    await db.$transaction(
      async (tx) => {
        await lockSettingsForChange(tx);
        order = place(cartId);
        // Let the order reach the lock, then switch its payment method off.
        await vi.waitFor(async () => {
          const [row] = await db.$queryRaw<{ count: number }[]>`
            SELECT count(*)::int AS "count" FROM pg_stat_activity
            WHERE "datname" = current_database() AND "wait_event_type" = 'Lock'`;
          expect(row?.count).toBeGreaterThan(0);
        }, 5000);
        await writeSetting(tx, paymentSwitchesKey, {
          BLIK: true,
          ONLINE: true,
          BANK_TRANSFER: false,
        });
      },
      { timeout: 15_000 },
    );
    expect(await order).toMatchObject(refused("payment_unavailable"));
  });
});

describe("sender", () => {
  it("saves the sender without personal data in the log", async () => {
    await db.storeSetting.deleteMany({ where: { key: shippingSenderKey } });
    expect(await saveSenderForm(senderInput())).toMatchObject({ ok: true });
    expect(await saveSenderForm(senderInput({ phone: "600 100 201" }))).toMatchObject({ ok: true });
    expect((await getSenderForm()).values).toMatchObject({
      company: "Sklep testowy",
      lockerDropOffPointId: "MCK01A",
    });
    const entry = await lastAudit("shipping_sender.update");
    expect(entry).toMatchObject({ after: { changedFields: ["phone"] } });
    const log = JSON.stringify(
      await db.auditLog.findMany({
        where: { actorId: admin.userId },
        select: { before: true, after: true },
      }),
    );
    for (const value of ["Jan Testowy", "Fikcyjna", "nadawca@example.com", "600100"]) {
      expect(log).not.toContain(value);
    }
  });

  it("asks the broker whether the drop-off locker exists", async () => {
    await saveSenderForm(senderInput());
    expect(await saveSenderForm(senderInput({ lockerDropOffPointId: "XYZ99X" }))).toEqual(
      refused("point_not_found"),
    );
    expect((await getSenderForm()).values.lockerDropOffPointId).toBe("MCK01A");
  });

  it("drops a locker code that no longer matters", async () => {
    const courier = senderInput({
      lockerDispatch: "courier_pickup",
      lockerDropOffPointId: "XYZ99X",
    });
    expect(await saveSenderForm(courier)).toMatchObject({ ok: true });
    expect((await getSenderForm()).values).toMatchObject({
      lockerDispatch: "courier_pickup",
      lockerDropOffPointId: "",
    });
  });

  it("does not overwrite a save from another tab", async () => {
    await saveSenderForm(senderInput());
    const { version } = await getSenderForm();
    await saveSenderForm(senderInput({ labelPageFormat: "a4" }));
    expect(await updateSender({ version, sender: senderInput() })).toEqual(
      refused("settings_changed"),
    );
  });
});

describe("integrations", () => {
  const secret = "integration-client-secret-value";
  const setFurgonetkaKeys = () => {
    vi.stubEnv("FURGONETKA_CLIENT_ID", "integration-client-id");
    vi.stubEnv("FURGONETKA_CLIENT_SECRET", secret);
  };

  it("answers and logs one word, whatever the server said", async () => {
    vi.stubEnv("SMTP_HOST", "mail.example.com");
    vi.spyOn(mailer, "verify").mockRejectedValue(
      Object.assign(new Error(`535 refused ${secret}`), { code: "EAUTH" }),
    );
    const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const answer = await testIntegration({ integration: "smtp" });
    expect(answer).toEqual({ ok: true, data: { outcome: "wrong_keys", unsupported: [] } });
    const entry = await lastAudit("integration.test");
    expect(entry).toMatchObject({ entityId: "smtp", after: { outcome: "wrong_keys" } });
    expect(JSON.stringify([entry, output.mock.calls])).not.toContain(secret);
  });

  it("refuses an integration without a test", async () => {
    expect(await testIntegration({ integration: "allegro" })).toEqual(refused("invalid_input"));
  });

  it("limits the tests and new connections together", async () => {
    vi.stubEnv("SMTP_HOST", "mail.example.com");
    const verify = vi.spyOn(mailer, "verify").mockResolvedValue(undefined);
    for (let count = 0; count < 10; count += 1) {
      expect(await testIntegration({ integration: "smtp" })).toMatchObject({ ok: true });
    }
    expect(await testIntegration({ integration: "smtp" })).toEqual(refused("rate_limited"));
    expect(await connectFurgonetka({})).toEqual(refused("rate_limited"));
    expect(verify).toHaveBeenCalledTimes(10);
    // Saving still works.
    expect(await save(shippingInput())).toMatchObject({ ok: true });
  });

  it("sends the owner to Furgonetka with a signed state and without the secret", async () => {
    vi.stubEnv("FURGONETKA_CLIENT_ID", "");
    expect(await connectFurgonetka({})).toEqual(refused("not_configured"));
    setFurgonetkaKeys();
    const answer = await connectFurgonetka({});
    if (!answer.ok) throw new Error(answer.error);
    const url = new URL(answer.data.url);
    expect(url.hostname).toMatch(/furgonetka\.pl$/);
    expect(verifyOAuthState("furgonetka", url.searchParams.get("state") ?? "")).toBe(true);
    expect(answer.data.url).not.toContain(secret);
    const entry = await lastAudit("integration.connect");
    expect(entry).toMatchObject({ after: { sandbox: true } });
    expect(JSON.stringify(entry)).not.toContain("integration-client");
  });

  it("only asks a connected account for its services, and repeats nothing it said", async () => {
    setFurgonetkaKeys();
    const accessToken = "integration-access-token-value";
    const nextMonth = new Date(Date.now() + 30 * 86_400_000);
    await createDbTokenStore("furgonetka").save({
      accessToken,
      refreshToken: "integration-refresh-token-value",
      accessExpiresAt: nextMonth,
      refreshExpiresAt: nextMonth,
    });
    const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const services = readFileSync("tests/fixtures/furgonetka/account-services.json", "utf8");
    const fetchFn = vi.fn<typeof fetch>(async () => new Response(services));
    vi.stubGlobal("fetch", fetchFn);
    try {
      expect(await testIntegration({ integration: "furgonetka" })).toMatchObject({
        data: { outcome: "ok" },
      });
      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0]!;
      expect(String(url)).toMatch(/\/account\/services$/);
      expect(init?.method).toBe("GET");

      fetchFn.mockImplementation(async () =>
        Response.json({ code: `Bearer ${accessToken}` }, { status: 500 }),
      );
      const answer = await testIntegration({ integration: "furgonetka" });
      expect(answer).toMatchObject({ data: { outcome: "no_answer" } });
      const entries = await db.auditLog.findMany({ where: { actorId: admin.userId } });
      const written = JSON.stringify([answer, entries, output.mock.calls]);
      expect(written).not.toMatch(/integration-(access|refresh)-token/);
    } finally {
      vi.unstubAllGlobals();
      await db.integrationToken.deleteMany({ where: { provider: "furgonetka" } });
    }
  });

  it("says that the account is not connected yet", async () => {
    setFurgonetkaKeys();
    await db.integrationToken.deleteMany({ where: { provider: "furgonetka" } });
    expect(await testIntegration({ integration: "furgonetka" })).toMatchObject({
      data: { outcome: "not_connected" },
    });
  });
});
