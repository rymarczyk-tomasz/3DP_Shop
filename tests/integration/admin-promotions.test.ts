import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/cache", async (original) => ({
  ...(await original<object>()),
  ...cache,
  revalidatePath: vi.fn(),
}));

import type { Prisma } from "@/generated/prisma/client";
import { PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import * as audit from "@/lib/admin/audit";
import { deleteCategory } from "@/lib/admin/category-actions";
import { getAdminOrder } from "@/lib/admin/order-details";
import { updateProduct } from "@/lib/admin/product-actions";
import { getAdminProduct } from "@/lib/admin/product-form";
import {
  createDiscountCode,
  createPromotion,
  deleteDiscountCode,
  deletePromotion,
  setDiscountCodeActive,
  setPromotionActive,
  updateDiscountCode,
  updatePromotion,
} from "@/lib/admin/promotion-actions";
import {
  getAdminDiscountCode,
  getAdminPromotion,
  listDiscountCodes,
  listPromotions,
} from "@/lib/admin/promotions";
import * as passwordCheck from "@/lib/auth/password-check";
import { createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { loadCartView } from "@/lib/cart/cart-view";
import { db } from "@/lib/db";
import { emailHmac } from "@/lib/crypto";
import { mailer } from "@/lib/email/mailer";
import { createOrder } from "@/lib/orders/create-order";
import { createRefund } from "@/lib/orders/create-refund";
import { expireUnpaidOrders } from "@/lib/orders/expire";
import { getEffectivePrice, rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { warsawDayKey } from "@/lib/warsaw-day";
import { checkoutSchema } from "@/lib/validation/checkout";
import type {
  BundleFormInput,
  DiscountCodeFormInput,
  PromotionFormInput,
  ScheduledSaleFormInput,
} from "@/lib/validation/promotion-forms";
import { bundleInput, discountCodeInput, scheduledSaleInput } from "../helpers/promotion-forms";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { removeOrders } from "./helpers/orders";

const prefix = "admin-promotions-test";
const codePrefix = "PROMOTEST";
const domain = "admin-promotions.example.com";
const email = `klient@${domain}`;
const ip = "203.0.113.82";
const dayMs = 86_400_000;
const daysFromNow = (days: number) => new Date(Date.now() + days * dayMs);

let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let adminWithout2fa: { cookie: string };
let customer: { cookie: string };
const { signedInAdmin, signedInCustomer } = adminAccounts(domain, () => sent);

// The shop of these tests: two categories with a holder and a stand.
let holders: string;
let stands: string;
let holder: string;
let stand: string;

async function removeFixtures() {
  await db.discountRedemption.deleteMany({
    where: { discountCode: { code: { startsWith: codePrefix } } },
  });
  for (const customerEmail of [email, ...Array.from({ length: 6 }, (_, i) => `${i}.${email}`)]) {
    const hmac = emailHmac(customerEmail);
    await db.consent.deleteMany({ where: { emailHmac: hmac } });
    await removeOrders(hmac);
  }
  await db.discountCode.deleteMany({ where: { code: { startsWith: codePrefix } } });
  await db.autoPromotion.deleteMany({ where: { name: { startsWith: prefix } } });
  const inTest = { slug: { startsWith: prefix } };
  await db.cart.deleteMany({ where: { items: { some: { product: inTest } } } });
  await db.priceHistory.deleteMany({ where: { product: inTest } });
  await db.product.deleteMany({ where: inTest });
  await db.category.deleteMany({ where: inTest });
  await db.redirect.deleteMany({ where: { fromPath: { startsWith: `/kategoria/${prefix}` } } });
}

const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

async function addProduct(name: string, categoryId: string, priceGross: number, active = true) {
  const { id } = await db.product.create({
    data: {
      slug: `${prefix}-${name}`,
      sku: `${prefix}-${name}`,
      name,
      description: "Opis.",
      priceGross,
      categoryId,
      ...(active ? { status: "ACTIVE", publishedAt: daysFromNow(-60) } : { status: "DRAFT" }),
    },
  });
  if (active) await rebuildPriceTimeline(id, daysFromNow(-60));
  return id;
}

const addCategory = async (name: string) =>
  (await db.category.create({ data: { slug: `${prefix}-${name}`, name } })).id;

beforeAll(async () => {
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  await removeUsers(`@${domain}`);
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  admin = await signedInAdmin({ twoFactor: true });
  adminWithout2fa = await signedInAdmin({ twoFactor: false });
  customer = await signedInCustomer();
});
afterAll(async () => {
  await removeFixtures();
  await db.auditLog.deleteMany({ where: { actorId: admin.userId } });
  await removeUsers(`@${domain}`);
});

beforeEach(async () => {
  vi.restoreAllMocks();
  vi.spyOn(mailer, "send").mockResolvedValue(undefined);
  cache.updateTag.mockClear();
  cache.refresh.mockClear();
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "admin:" } } });
  await removeFixtures();
  holders = await addCategory("holders");
  stands = await addCategory("stands");
  holder = await addProduct("holder", holders, 5999);
  stand = await addProduct("stand", stands, 3333);
  actAs(admin.cookie);
});

const codeInput = (name: string, changes: Partial<DiscountCodeFormInput> = {}) =>
  discountCodeInput({ code: `${codePrefix}${name}`, ...changes });
const saleInput = (changes: Partial<ScheduledSaleFormInput> = {}) =>
  scheduledSaleInput({
    name: `${prefix} sale`,
    scope: { kind: "selected", categoryIds: [holders], productIds: [] },
    ...changes,
  });
const setInput = (changes: Partial<BundleFormInput> = {}) =>
  bundleInput({
    name: `${prefix} set`,
    parts: [{ value: `category:${holders}` }, { value: `product:${stand}` }],
    ...changes,
  });

async function addCode(name: string, changes: Partial<DiscountCodeFormInput> = {}) {
  const result = await createDiscountCode({ discountCode: codeInput(name, changes) });
  if (!result.ok) throw new Error(`not created: ${result.error}`);
  return result.data.id;
}

async function addPromotion(promotion: PromotionFormInput) {
  const result = await createPromotion({ promotion });
  if (!result.ok) throw new Error(`not created: ${result.error}`);
  return result.data.id;
}

async function openCode(id: string) {
  const found = await getAdminDiscountCode(id);
  if (!found) throw new Error("no such code");
  return found.discountCode;
}

async function openPromotion(id: string) {
  const found = await getAdminPromotion(id);
  if (!found) throw new Error("no such promotion");
  return found.promotion;
}

async function editCode(id: string, changes: Partial<DiscountCodeFormInput>) {
  const { version, values } = await openCode(id);
  return updateDiscountCode({ id, version, discountCode: { ...values, ...changes } });
}

async function editPromotion(id: string, changes: Partial<PromotionFormInput>) {
  const { version, values } = await openPromotion(id);
  return updatePromotion({ id, version, promotion: { ...values, ...changes } });
}

const switchCode = async (id: string, active: boolean) =>
  setDiscountCodeActive({ id, version: (await openCode(id)).version, active });
const switchPromotion = async (id: string, active: boolean) =>
  setPromotionActive({ id, version: (await openPromotion(id)).version, active });
const removeCode = async (id: string) =>
  deleteDiscountCode({ id, version: (await openCode(id)).version });
const removePromotion = async (id: string) =>
  deletePromotion({ id, version: (await openPromotion(id)).version });

const refused = (error: string) => ({ ok: false, error });
const priceOf = async (productId: string) => (await getEffectivePrice(productId)).gross;
const historyOf = async (productId: string) =>
  (await db.priceHistory.findMany({ where: { productId }, orderBy: { validFrom: "asc" } })).map(
    ({ effectiveGross, promotionId }) => [effectiveGross, promotionId],
  );

async function makeCart(items: Record<string, number>, discountCode: string | null = null) {
  const { id } = await db.cart.create({
    data: {
      tokenHash: hashCartToken(createCartToken()),
      expiresAt: daysFromNow(1),
      discountCode,
      items: {
        create: Object.entries(items).map(([productId, quantity]) => ({ productId, quantity })),
      },
    },
  });
  return id;
}

function placeCart(cartId: string, customerEmail = email) {
  return createOrder({
    data: checkoutSchema.parse({
      contact: { name: "Jan Testowy", email: customerEmail, phone: "600100200" },
      shipping: { carrier: ShippingCarrier.INPOST_LOCKER, pickupPointId: "MCK01A" },
      payment: { method: PaymentMethod.BANK_TRANSFER },
      invoice: { wantsInvoice: false },
      consents: { terms: true, privacy: true },
    }),
    cartId,
    userId: null,
  });
}

const order = async (
  items: Record<string, number>,
  code: string | null = null,
  { customerEmail = email } = {},
) => placeCart(await makeCart(items, code && `${codePrefix}${code}`), customerEmail);

async function placed(...input: Parameters<typeof order>) {
  const result = await order(...input);
  if (!result.ok) throw new Error(`no order: ${result.error} ${result.discountReason}`);
  return result.order;
}

// How many connections to this database wait for a lock.
async function waitingForLocks(): Promise<number> {
  const [row] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS "count" FROM pg_stat_activity
    WHERE "datname" = current_database() AND "wait_event_type" = 'Lock'`;
  return row?.count ?? 0;
}

// Starts the calls one by one, each when the one before already waits, then lets go of the lock.
async function whileLocked<A, B>(
  lock: (tx: Prisma.TransactionClient) => Promise<unknown>,
  [first, second]: [() => Promise<A>, () => Promise<B>],
): Promise<[A, B]> {
  let results: Promise<[A, B]> | undefined;
  await db.$transaction(
    async (tx) => {
      await lock(tx);
      const started = first();
      await vi.waitFor(async () => expect(await waitingForLocks()).toBe(1), 5000);
      results = Promise.all([started, second()]);
      await vi.waitFor(async () => expect(await waitingForLocks()).toBe(2), 5000);
    },
    { timeout: 15_000 },
  );
  return results!;
}

describe("authorisation of the promotion actions", () => {
  it("refuses everyone but an admin with 2FA", async () => {
    const code = await addCode("AUTH");
    const sale = await addPromotion(saleInput());
    const openedCode = await openCode(code);
    const openedSale = await openPromotion(sale);
    cache.updateTag.mockClear();
    for (const cookie of [undefined, customer.cookie, adminWithout2fa.cookie]) {
      actAs(cookie);
      for (const call of [
        () => createDiscountCode({ discountCode: codeInput("OTHER") }),
        () => updateDiscountCode({ ...openedCode, discountCode: openedCode.values }),
        () => setDiscountCodeActive({ ...openedCode, active: false }),
        () => deleteDiscountCode(openedCode),
        () => createPromotion({ promotion: setInput() }),
        () => updatePromotion({ ...openedSale, promotion: openedSale.values }),
        () => setPromotionActive({ ...openedSale, active: false }),
        () => deletePromotion(openedSale),
      ]) {
        await expect(call()).resolves.toEqual(refused("unauthorized"));
      }
    }
    expect(cache.updateTag).not.toHaveBeenCalled();
    expect((await openCode(code)).values.active).toBe(true);
    expect((await openPromotion(sale)).values.active).toBe(true);
  });

  it("refuses data the forms would not send", async () => {
    await expect(
      createDiscountCode({
        discountCode: codeInput("BAD", { discount: { type: "PERCENT", value: "101" } }),
      }),
    ).resolves.toEqual(refused("invalid_input"));
    await expect(createPromotion({ promotion: saleInput({ percent: "100" }) })).resolves.toEqual(
      refused("invalid_input"),
    );
    // Nothing that does not exist may be stored in a scope.
    const missing = { kind: "selected" as const, categoryIds: ["missing"], productIds: [] };
    await expect(
      createDiscountCode({ discountCode: codeInput("BAD", { scope: missing }) }),
    ).resolves.toEqual(refused("scope_missing"));
    await expect(createPromotion({ promotion: saleInput({ scope: missing }) })).resolves.toEqual(
      refused("scope_missing"),
    );
    await expect(
      createPromotion({
        promotion: setInput({
          parts: [{ value: `product:${holder}` }, { value: "product:missing" }],
        }),
      }),
    ).resolves.toEqual(refused("scope_missing"));
  });
});

describe("discount codes in the panel", () => {
  it("stores what the checkout then applies", async () => {
    const id = await addCode("Mixed", {
      discount: { type: "AMOUNT", value: "10,01" },
      minCart: "90",
      scope: { kind: "selected", categoryIds: [stands], productIds: [] },
    });
    expect((await openCode(id)).values).toMatchObject({
      code: `${codePrefix}MIXED`,
      discount: { type: "AMOUNT", value: "10,01" },
      minCart: "90,00",
      scope: { kind: "selected", categoryIds: [stands] },
    });
    const { totals } = await loadCartView(
      await makeCart({ [holder]: 1, [stand]: 1 }, `${codePrefix}MIXED`),
    );
    expect(totals).toMatchObject({ codeDiscountGross: 1001, totalGross: 8331 });
    const below = await loadCartView(await makeCart({ [holder]: 1 }, `${codePrefix}MIXED`));
    expect(below.totals.discount).toMatchObject({ status: "rejected", reason: "below_minimum" });
  });

  it("allows a code once, whatever its case, also in two parallel saves", async () => {
    const results = await Promise.all(
      ["twice", "TWICE", "Twice"].map((name) =>
        createDiscountCode({ discountCode: codeInput(name) }),
      ),
    );
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    for (const result of results.filter(({ ok }) => !ok)) {
      expect(result).toEqual(refused("code_taken"));
    }
    const other = await addCode("OTHER");
    await expect(editCode(other, { code: `${codePrefix}twice` })).resolves.toEqual(
      refused("code_taken"),
    );
  });

  it("refuses to overwrite what another tab saved", async () => {
    const id = await addCode("TABS");
    const { version, values } = await openCode(id);
    const save = (maxUses: string) =>
      updateDiscountCode({ id, version, discountCode: { ...values, maxUses } });
    const results = await Promise.all([save("5"), save("6")]);
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    expect(results).toContainEqual(refused("promotion_changed"));
    // The switch in the list counts as a change too, and so does a deletion of what was not seen.
    const opened = await openCode(id);
    await switchCode(id, false);
    await expect(
      updateDiscountCode({ id, version: opened.version, discountCode: opened.values }),
    ).resolves.toEqual(refused("promotion_changed"));
    await expect(deleteDiscountCode({ id, version: opened.version })).resolves.toEqual(
      refused("list_outdated"),
    );
  });

  it("keeps an open form valid while customers use the code", async () => {
    const id = await addCode("OPEN");
    const { version, values } = await openCode(id);
    await placed({ [holder]: 1 }, "OPEN");
    await expect(
      updateDiscountCode({ id, version, discountCode: { ...values, maxUses: "1" } }),
    ).resolves.toMatchObject({ ok: true });
    const [row] = (await listDiscountCodes()).filter((code) => code.id === id);
    expect(row).toMatchObject({ usedCount: 1, maxUses: 1, state: "used_up", everUsed: true });
  });

  it("keeps a used code and what it stood for, also after the order was cancelled", async () => {
    const id = await addCode("USED");
    const { id: orderId } = await placed({ [holder]: 1 }, "USED");
    await expireUnpaidOrders(daysFromNow(4));
    await expect(removeCode(id)).resolves.toEqual(refused("promotion_used"));
    for (const changes of [
      { code: `${codePrefix}NEW` },
      { discount: { type: "PERCENT" as const, value: "20" } },
      { discount: { type: "FREE_SHIPPING" as const, value: "" } },
    ]) {
      await expect(editCode(id, changes)).resolves.toEqual(refused("code_used"));
    }
    await expect(editCode(id, { maxUses: "3" })).resolves.toMatchObject({ ok: true });
    await expect(switchCode(id, false)).resolves.toMatchObject({ ok: true });
    await expect(order({ [holder]: 1 }, "USED")).resolves.toMatchObject({
      error: "discount_rejected",
      discountReason: "inactive",
    });
    await expect(db.order.findUniqueOrThrow({ where: { id: orderId } })).resolves.toMatchObject({
      discountCode: `${codePrefix}USED`,
      discountGross: 600,
    });
  });

  it("deletes a code nobody used", async () => {
    const id = await addCode("UNUSED");
    const { version } = await openCode(id);
    await expect(removeCode(id)).resolves.toMatchObject({ ok: true });
    await expect(getAdminDiscountCode(id)).resolves.toBeNull();
    await expect(setDiscountCodeActive({ id, version, active: true })).resolves.toEqual(
      refused("not_found"),
    );
  });

  it("never goes over the limits set in the form when customers order at once", async () => {
    const total = await addCode("TOTAL", { maxUses: "2" });
    const orders = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        order({ [holder]: 1 }, "TOTAL", { customerEmail: `${index}.${email}` }),
      ),
    );
    expect(orders.filter(({ ok }) => ok)).toHaveLength(2);
    await expect(
      db.discountCode.findUniqueOrThrow({ where: { id: total } }),
    ).resolves.toMatchObject({ usedCount: 2 });

    await addCode("PERSON", { maxUsesPerCustomer: "1" });
    const same = await Promise.all(
      Array.from({ length: 3 }, () => order({ [holder]: 1 }, "PERSON")),
    );
    expect(same.filter(({ ok }) => ok)).toHaveLength(1);
    expect(same.filter(({ ok }) => !ok)).toContainEqual(
      expect.objectContaining({ discountReason: "customer_limit" }),
    );
  });

  it("puts an order wholly before or wholly after a change of the code", async () => {
    for (let round = 0; round < 4; round += 1) {
      const name = `RACE${round}`;
      const id = await addCode(name);
      const { version, values } = await openCode(id);
      const [result, edit] = await Promise.all([
        order({ [holder]: 1 }, name),
        updateDiscountCode({
          id,
          version,
          discountCode: { ...values, discount: { type: "PERCENT", value: "50" } },
        }),
      ]);
      if (!result.ok) throw new Error("no order");
      const { discountGross } = await db.order.findUniqueOrThrow({
        where: { id: result.order.id },
      });
      // Either the order came first and the used code kept its value, or it got the new one.
      expect([edit.ok, discountGross]).toEqual(edit.ok ? [true, 3000] : [false, 600]);
    }
  });

  it("writes who changed what to the audit log, or changes nothing", async () => {
    const id = await addCode("AUDIT");
    await editCode(id, { maxUses: "7" });
    const entries = await db.auditLog.findMany({
      where: { entityId: id },
      orderBy: { createdAt: "asc" },
    });
    expect(entries.map(({ action, actorId }) => [action, actorId])).toEqual([
      ["discount_code.create", admin.userId],
      ["discount_code.update", admin.userId],
    ]);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(audit, "recordAudit").mockRejectedValue(new Error("no audit"));
    await expect(switchCode(id, false)).resolves.toEqual(refused("server_error"));
    expect((await openCode(id)).values.active).toBe(true);
  });
});

describe("an order that waits for a change of a promotion", () => {
  it("pays the price from after the change", async () => {
    const id = await addPromotion(saleInput());
    const cartId = await makeCart({ [holder]: 1 });
    const { version } = await openPromotion(id);
    // The switch waits for the product with the promotions locked, and the checkout behind it.
    const [switched, ordered] = await whileLocked(
      (tx) => tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${holder} FOR UPDATE`,
      [() => setPromotionActive({ id, version, active: false }), () => placeCart(cartId)],
    );
    expect(switched).toMatchObject({ ok: true });
    if (!("order" in ordered)) throw new Error("no order");
    await expect(
      db.order.findUniqueOrThrow({ where: { id: ordered.order.id } }),
    ).resolves.toMatchObject({ itemsGross: 5999 });
  });
});

describe("an order next to a product that is being saved", () => {
  it("never mixes the old price with the new category", async () => {
    await addPromotion(
      setInput({
        parts: [`category:${holders}`, `category:${stands}`].map((value) => ({ value })),
      }),
    );
    // Two stands make no set until one of them moves to the holders, dearer from that moment.
    const other = await addProduct("other", stands, 1000);
    const cartId = await makeCart({ [other]: 1, [stand]: 1 });
    const opened = (await getAdminProduct(other))!;
    const [saved, ordered] = await whileLocked(
      (tx) => tx.$queryRaw`SELECT 1 FROM "Product" WHERE "id" = ${other} FOR UPDATE`,
      [
        () =>
          updateProduct({
            productId: other,
            version: opened.version,
            product: { ...opened.values, categoryId: holders, price: "50,00" },
          }),
        () => placeCart(cartId),
      ],
    );
    expect(saved).toMatchObject({ ok: true });
    if (!("order" in ordered)) throw new Error("no order");
    await expect(
      db.order.findUniqueOrThrow({ where: { id: ordered.order.id } }),
    ).resolves.toMatchObject({ itemsGross: 8333, discountGross: 1250 });
  });
});

describe("settings that cannot be read", () => {
  it("give the prices back when the sale is switched off", async () => {
    const id = await addPromotion(saleInput());
    await db.autoPromotion.update({ where: { id }, data: { config: { percent: 200 } } });
    expect(await priceOf(holder)).toBe(4799);
    await expect(switchPromotion(id, false)).resolves.toMatchObject({ ok: true });
    expect(await priceOf(holder)).toBe(5999);
  });

  it("open as an empty choice, never as the whole shop", async () => {
    for (const scope of [{}, { categoryIds: "all" }, { categoryIds: [], productIds: [] }]) {
      const code = await addCode("BROKEN");
      await db.discountCode.update({ where: { id: code }, data: { scope } });
      expect((await openCode(code)).values.scope).toMatchObject({ kind: "selected" });
      await expect(editCode(code, { maxUses: "1" })).resolves.toEqual(refused("invalid_input"));
      await expect(order({ [holder]: 1 }, "BROKEN")).resolves.toMatchObject({
        discountReason: "inactive",
      });
      await removeCode(code);

      const sale = await addPromotion(saleInput());
      await db.autoPromotion.update({
        where: { id: sale },
        data: { config: { percent: 20, scope } },
      });
      await rebuildPriceTimeline(holder);
      expect(await priceOf(holder)).toBe(5999);
      expect((await openPromotion(sale)).values).toMatchObject({ scope: { kind: "selected" } });
      await db.autoPromotion.delete({ where: { id: sale } });
    }
  });
});

describe("a list opened earlier", () => {
  it("does not switch on what it does not show", async () => {
    const code = await addCode("STALE", { active: false });
    const sale = await addPromotion(saleInput({ active: false }));
    const seenCode = await openCode(code);
    const seenSale = await openPromotion(sale);
    await editCode(code, { discount: { type: "PERCENT", value: "90" } });
    await editPromotion(sale, { percent: "90" });
    await expect(setDiscountCodeActive({ ...seenCode, active: true })).resolves.toEqual(
      refused("list_outdated"),
    );
    await expect(setPromotionActive({ ...seenSale, active: true })).resolves.toEqual(
      refused("list_outdated"),
    );
    expect(await priceOf(holder)).toBe(5999);
    // Saying what is already so changes nothing.
    await expect(setPromotionActive({ ...seenSale, active: false })).resolves.toMatchObject({
      ok: true,
    });
  });
});

describe("a scheduled sale", () => {
  it("lowers the prices of its scope and shows the lowest price of 30 days", async () => {
    const draft = await addProduct("draft", holders, 5000, false);
    const id = await addPromotion(saleInput());
    await expect(getEffectivePrice(holder)).resolves.toMatchObject({
      gross: 4799, // 20% of 59.99 is 11.998
      regularGross: 5999,
      isReduced: true,
      lowestPrice30dGross: 5999,
    });
    expect(await priceOf(stand)).toBe(3333);
    // Nobody has seen the draft yet, so it has no history.
    expect(await historyOf(draft)).toEqual([]);
    expect(cache.updateTag).toHaveBeenCalled();
    expect(await listPromotions()).toContainEqual(
      expect.objectContaining({ id, percent: 20, state: "active" }),
    );
  });

  it("ends at once when it is switched off, and keeps its real days", async () => {
    const id = await addPromotion(saleInput());
    await switchPromotion(id, false);
    expect(await priceOf(holder)).toBe(5999);
    expect(await historyOf(holder)).toEqual([
      [5999, null],
      [4799, id],
      [5999, null],
    ]);
    // Prices were lowered for a while, so it cannot be erased.
    await expect(removePromotion(id)).resolves.toEqual(refused("promotion_used"));
    // Back on, it is a new reduction: the last 30 days hold its own low price.
    await switchPromotion(id, true);
    await expect(getEffectivePrice(holder)).resolves.toMatchObject({
      gross: 4799,
      lowestPrice30dGross: 4799,
    });
  });

  it("is planned ahead, moved to another category and deleted before it starts", async () => {
    const id = await addPromotion(saleInput({ days: { from: "2099-01-10", to: "2099-01-12" } }));
    expect(await historyOf(holder)).toEqual([
      [5999, null],
      [4799, id],
      [5999, null],
    ]);
    await editPromotion(id, {
      scope: { kind: "selected", categoryIds: [stands], productIds: [] },
    } as Partial<PromotionFormInput>);
    expect(await historyOf(holder)).toEqual([[5999, null]]);
    expect(await historyOf(stand)).toHaveLength(3);
    await expect(removePromotion(id)).resolves.toMatchObject({ ok: true });
    expect(await historyOf(stand)).toEqual([[3333, null]]);
  });

  it("follows a product that changes its price or its category", async () => {
    await addPromotion(saleInput());
    const saveProduct = async (id: string, changes: object) => {
      const opened = await getAdminProduct(id);
      if (!opened) throw new Error("no such product");
      const { version, values } = opened;
      return updateProduct({ productId: id, version, product: { ...values, ...changes } });
    };
    await expect(saveProduct(holder, { price: "100" })).resolves.toMatchObject({ ok: true });
    expect(await priceOf(holder)).toBe(8000);
    await expect(saveProduct(holder, { categoryId: stands })).resolves.toMatchObject({ ok: true });
    expect(await priceOf(holder)).toBe(10_000);
    await expect(saveProduct(stand, { categoryId: holders })).resolves.toMatchObject({ ok: true });
    expect(await priceOf(stand)).toBe(2666); // 20% of 33.33 is 6.666
  });

  it("never misses a product that is saved at the same moment", async () => {
    for (let round = 0; round < 4; round += 1) {
      const id = await addPromotion(saleInput({ active: false }));
      const opened = await getAdminProduct(holder);
      if (!opened) throw new Error("no such product");
      const price = `${70 + round},00`;
      const results = await Promise.all([
        switchPromotion(id, true),
        updateProduct({
          productId: holder,
          version: opened.version,
          product: { ...opened.values, price },
        }),
      ]);
      expect(results.map(({ ok }) => ok)).toEqual([true, true]);
      expect(await priceOf(holder)).toBe((70 + round) * 80);
      const open = await db.priceHistory.count({ where: { productId: holder, validTo: null } });
      expect(open).toBe(1);
      await switchPromotion(id, false);
    }
  });

  it("no longer covers the products of a deleted category", async () => {
    const id = await addPromotion(saleInput());
    await db.product.update({ where: { id: holder }, data: { deletedAt: new Date() } });
    const { updatedAt } = await db.category.findUniqueOrThrow({ where: { id: holders } });
    await expect(
      deleteCategory({
        categoryId: holders,
        version: updatedAt.toISOString(),
        successorId: stands,
      }),
    ).resolves.toMatchObject({ ok: true });
    expect(await priceOf(holder)).toBe(5999);
    // The form no longer offers the category, and an empty choice is not the whole shop.
    const { version, values } = await openPromotion(id);
    expect(values).toMatchObject({ scope: { kind: "selected", categoryIds: [] } });
    await expect(updatePromotion({ id, version, promotion: values })).resolves.toEqual(
      refused("invalid_input"),
    );
  });

  it("refuses to overwrite what another tab saved", async () => {
    const id = await addPromotion(saleInput());
    const { version, values } = await openPromotion(id);
    await editPromotion(id, { percent: "30" });
    await expect(
      updatePromotion({ id, version, promotion: { ...values, percent: "10" } }),
    ).resolves.toEqual(refused("promotion_changed"));
    expect(await priceOf(holder)).toBe(4199);
    // A sale does not turn into a bundle.
    const opened = await openPromotion(id);
    await expect(
      updatePromotion({ id, version: opened.version, promotion: setInput() }),
    ).resolves.toEqual(refused("not_found"));
  });
});

describe("a bundle", () => {
  // 15% of 59.99 + 33.33 = 93.32 zł is 13.998 zł.
  const discount = 1400;

  it("lowers the cart without touching the prices in the shop", async () => {
    await addPromotion(setInput());
    expect(await priceOf(holder)).toBe(5999);
    const { totals } = await loadCartView(await makeCart({ [holder]: 2, [stand]: 1 }));
    expect(totals).toMatchObject({
      itemsGross: 15_331,
      promotionDiscountGross: discount,
      totalGross: 13_931,
    });
    // A product on sale is out of the set.
    await addPromotion(saleInput({ percent: "1" }));
    const reduced = await loadCartView(await makeCart({ [holder]: 2, [stand]: 1 }));
    expect(reduced.totals.promotionDiscountGross).toBe(0);
  });

  it("stays in the order the way it was, with its own row next to the code", async () => {
    const id = await addPromotion(setInput());
    const extra = await addProduct("extra", stands, 1005);
    await addCode("BOTH");
    const { id: orderId, number } = await placed({ [holder]: 1, [stand]: 1, [extra]: 1 }, "BOTH");
    const read = async () => {
      const { discounts, items, totalGross } = (await getAdminOrder(number))!;
      return { discounts, totalGross, lines: items.map(({ lineTotalGross }) => lineTotalGross) };
    };
    const before = await read();
    expect(before.discounts).toEqual([
      { label: `${prefix} set`, amountGross: discount },
      // Half a grosz up: 10% of 10.05 zł.
      { label: expect.stringContaining(`${codePrefix}BOTH`), amountGross: 101 },
    ]);
    const { itemsGross, discountGross } = await db.order.findUniqueOrThrow({
      where: { id: orderId },
    });
    expect(discountGross).toBe(discount + 101);
    expect(before.lines.reduce((sum, gross) => sum + gross, 0)).toBe(itemsGross - discountGross);

    await editPromotion(id, { name: `${prefix} renamed`, percent: "50" });
    await switchPromotion(id, false);
    expect(await read()).toEqual(before);
    await expect(removePromotion(id)).resolves.toEqual(refused("promotion_used"));
  });

  it("is not deleted while an order that uses it is being placed", async () => {
    const id = await addPromotion(setInput());
    const { version } = await openPromotion(id);
    const cartId = await makeCart({ [holder]: 1, [stand]: 1 });
    // The checkout has locked the promotions and waits for its cart when the deletion comes.
    const [ordering, deleting] = await whileLocked(
      (tx) => tx.$queryRaw`SELECT 1 FROM "Cart" WHERE "id" = ${cartId} FOR UPDATE`,
      [() => placeCart(cartId), () => deletePromotion({ id, version })],
    );
    expect(ordering).toMatchObject({ ok: true });
    expect(deleting).toEqual(refused("promotion_used"));
  });

  it("is refunded with the discount of the returned units, down to the last grosz", async () => {
    // 10% of 10.05 + 33.33 zł is 4.338 zł: 1.01 zł off the odd one and 3.33 zł off the stand.
    await addPromotion(setInput({ percent: "10" }));
    const odd = await addProduct("odd", holders, 1005);
    const { id: orderId, totalGross } = await placed({ [odd]: 2, [stand]: 1 });
    await db.order.update({
      where: { id: orderId },
      data: { status: "PAID", paidAt: new Date(), payments: { deleteMany: {} } },
    });
    await db.payment.create({
      data: {
        orderId,
        method: "BANK_TRANSFER",
        provider: "manual",
        amountGross: totalGross,
        status: "SUCCEEDED",
      },
    });
    const items = await db.orderItem.findMany({ where: { orderId } });
    const itemOf = (productId: string) => items.find((item) => item.productId === productId)!;
    const { shippingGross } = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    const refund = (
      selections: { orderItemId: string; quantity: number }[],
      includeShipping: boolean,
      seenRefundCount: number,
      seenAmountGross: number,
    ) =>
      createRefund(
        {
          orderId,
          what: { kind: "order", selections, includeShipping },
          seenRefundCount,
          seenAmountGross,
          transfer: { day: warsawDayKey(new Date()), reference: null },
        },
        { actorLabel: `admin:${admin.userId}`, audit: { actorId: admin.userId, ip: null } },
      );
    const oddLine = itemOf(odd).lineTotalGross;
    const standLine = itemOf(stand).lineTotalGross;
    expect([oddLine, standLine]).toEqual([1909, 3000]);

    // Half a grosz goes up, and the last unit gets what is left of the line.
    const first = 955;
    await refund([{ orderItemId: itemOf(odd).id, quantity: 1 }], false, 0, first);
    await refund(
      [
        { orderItemId: itemOf(odd).id, quantity: 1 },
        { orderItemId: itemOf(stand).id, quantity: 1 },
      ],
      true,
      1,
      totalGross - first,
    );
    const refunds = await db.refund.findMany({ where: { orderId } });
    expect(refunds.map(({ amountGross }) => amountGross).sort((a, b) => a - b)).toEqual(
      [first, totalGross - first].sort((a, b) => a - b),
    );
    expect(totalGross).toBe(oddLine + standLine + shippingGross);
  });
});
