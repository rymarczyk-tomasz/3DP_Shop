import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  headers: new Headers({ "x-forwarded-for": "203.0.113.117" }),
}));
const cache = vi.hoisted(() => ({ updateTag: vi.fn(), revalidateTag: vi.fn(), refresh: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined }),
  headers: async () => request.headers,
}));
vi.mock("next/cache", async (original) => ({ ...(await original<object>()), ...cache }));

import { ConsentType, OrderStatus, type ReviewStatus } from "@/generated/prisma/enums";
import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { eraseAccount, eraseGuest } from "@/lib/account/delete-account";
import { buildGuestExport } from "@/lib/account/export";
import { listAccountOrders } from "@/lib/account/orders";
import { getAdminCustomer } from "@/lib/admin/customers";
import { publishReview, rejectReview } from "@/lib/admin/review-actions";
import { listAdminReviews } from "@/lib/admin/reviews";
import { updateReviewsSettings } from "@/lib/admin/settings-actions";
import * as passwordCheck from "@/lib/auth/password-check";
import { catalogTag } from "@/lib/catalog/cached";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { mailer, type MailMessage } from "@/lib/email/mailer";
import { retryNotifications } from "@/lib/notifications/retry";
import { submitReviewsAction, withdrawReviewRequestAction } from "@/lib/reviews/actions";
import { mailboxWithdrawalPath, orderWithdrawalPath } from "@/lib/reviews/links";
import { loadReviewForm, loadReviewLinks, saveReviews } from "@/lib/reviews/order-reviews";
import { fetchProductReviews } from "@/lib/reviews/product-reviews";
import { requestReviews } from "@/lib/reviews/request-email";
import { reviewsKey } from "@/lib/settings/reviews";
import { adminAccounts } from "./helpers/admin";
import { captureAuthEmails, removeUsers, requestHeaders } from "./helpers/auth";
import { createBuyer } from "./helpers/buyer";

const buyer = createBuyer("reviews-test");
const adminDomain = "reviews-admin.example.com";
const ip = "203.0.113.118";
const day = 24 * 60 * 60 * 1000;
const consents = { terms: true, privacy: true, reviewRequest: true } as const;
const five = { rating: 5, body: "Trzyma mocno." };

let productId = "";
let otherProductId = "";
let sent: ReturnType<typeof captureAuthEmails>;
let admin: { userId: string; cookie: string };
let customer: { userId: string; cookie: string };
let mails: MailMessage[] = [];

const daysAgo = (days: number) => new Date(Date.now() - days * day);
const asGuest = () => {
  request.headers = new Headers({ "x-forwarded-for": "203.0.113.117" });
};
const actAs = (cookie?: string) => {
  request.headers = requestHeaders({ ip, cookie });
};

const setReviews = (value: { enabledSince: Date | null; collectConsent: boolean }) => {
  const saved = { ...value, enabledSince: value.enabledSince?.toISOString() ?? null };
  return db.storeSetting.upsert({
    where: { key: reviewsKey },
    update: { value: saved },
    create: { key: reviewsKey, value: saved },
  });
};
const switchOn = () => setReviews({ enabledSince: daysAgo(100), collectConsent: true });
const switchOff = () => setReviews({ enabledSince: null, collectConsent: false });

async function placeOrder(email = `klient.${randomUUID()}@${buyer.domain}`, userId?: string) {
  const order = await buyer.order(
    { contact: { name: "Jan Testowy", email, phone: "600100200" }, consents },
    { userId },
  );
  return { ...order, email };
}

async function delivered(days = 8, email?: string, userId?: string) {
  const order = await placeOrder(email, userId);
  await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.DELIVERED } });
  await db.orderEvent.create({
    data: { orderId: order.id, type: "STATUS_DELIVERED", actor: "test", createdAt: daysAgo(days) },
  });
  return order;
}

async function review(status: ReviewStatus = "PENDING", days?: number) {
  const order = await delivered(days);
  const saved = await saveReviews(order.id, {
    authorName: "Jan",
    reviews: [{ productId, ...five }],
  });
  expect(saved).toEqual({ ok: true, count: 1 });
  const row = await db.review.update({
    where: { orderId_productId: { orderId: order.id, productId } },
    data: { status, ...(status === "PENDING" ? {} : { moderatedAt: new Date() }) },
  });
  return { order, ...row };
}

const requestRow = (orderId: string) =>
  db.notification.findUnique({ where: { dedupeKey: `REVIEW_REQUEST:order:${orderId}` } });
const mailsTo = (email: string) => mails.filter(({ to }) => to === email);
const tokenOf = (path: string) => path.split("/").at(-1);
// What the page of the admin sends with a decision.
const seen = async (reviewId: string) => {
  const row = await db.review.findUniqueOrThrow({ where: { id: reviewId } });
  return { reviewId, seenStatus: row.status, seenModeratedAt: row.moderatedAt };
};

beforeAll(async () => {
  await buyer.create();
  await removeUsers(`@${adminDomain}`);
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  const accounts = adminAccounts(adminDomain, () => sent);
  admin = await accounts.signedInAdmin({ twoFactor: true });
  customer = await accounts.signedInCustomer();
  const product = await db.product.findUniqueOrThrow({ where: { slug: "reviews-test" } });
  productId = product.id;
  const other = await db.product.create({
    data: {
      slug: "reviews-test-other",
      sku: "REVIEWS-TEST-OTHER",
      name: "Podstawka testowa",
      description: "Test",
      priceGross: 1000,
      status: "ACTIVE",
      categoryId: product.categoryId,
    },
  });
  otherProductId = other.id;
});

beforeEach(async () => {
  mails = [];
  vi.spyOn(mailer, "send").mockImplementation(async (message) => {
    mails.push(message);
  });
  cache.updateTag.mockClear();
  asGuest();
  await db.review.deleteMany({ where: { productId: { in: [productId, otherProductId] } } });
  // An order of an earlier test must not get its e-mail in the middle of another one.
  await db.order.updateMany({
    where: { email: { endsWith: `@${buyer.domain}` } },
    data: { reviewEmailAgreedAt: null },
  });
  await db.rateLimit.deleteMany({
    where: { OR: [{ key: { startsWith: "reviews:" } }, { key: { startsWith: "admin:" } }] },
  });
  await switchOn();
});

afterAll(async () => {
  await db.storeSetting.deleteMany({ where: { key: reviewsKey } });
  await db.auditLog.deleteMany({ where: { ip } });
  await db.review.deleteMany({ where: { productId: { in: [productId, otherProductId] } } });
  await db.product.deleteMany({ where: { id: otherProductId } });
  await db.discountRedemption.deleteMany({
    where: { order: { email: { endsWith: `@${buyer.domain}` } } },
  });
  // Orders without personal data have no address to find them by.
  const erased = await db.order.findMany({
    where: { email: { endsWith: "@anonymized.invalid" }, items: { some: { productId } } },
    select: { id: true },
  });
  for (const { id } of erased) {
    await db.order.update({ where: { id }, data: { email: `${id}@${buyer.domain}` } });
  }
  await buyer.remove();
  await removeUsers(`@${adminDomain}`);
});

describe("the box at the checkout", () => {
  it("is recorded with the order alone, which holds the state", async () => {
    const { id } = await placeOrder();
    const order = await db.order.findUniqueOrThrow({ where: { id } });
    expect(order.reviewEmailAgreedAt).toBeInstanceOf(Date);
    const rows = await db.consent.findMany({
      where: { orderId: id, type: ConsentType.REVIEW_REQUEST },
    });
    expect(rows).toHaveLength(1);
    // An earlier version of the shop finds consents by these two and cannot read this type.
    expect(rows[0]).toMatchObject({
      granted: true,
      source: "checkout",
      userId: null,
      emailHmac: null,
    });
  });

  it("counts for nothing unticked, or while the shop does not ask", async () => {
    const without = await buyer.order();
    await switchOff();
    const ignored = await placeOrder();
    for (const { id } of [without, ignored]) {
      expect((await db.order.findUniqueOrThrow({ where: { id } })).reviewEmailAgreedAt).toBeNull();
      expect(
        await db.consent.count({ where: { orderId: id, type: ConsentType.REVIEW_REQUEST } }),
      ).toBe(0);
    }
  });
});

describe("the request-reviews job", () => {
  it("sends one e-mail with working links, once", async () => {
    const order = await delivered();
    await expect(requestReviews()).resolves.toEqual({ sent: 1, failed: 0 });
    const [mail] = mailsTo(order.email);
    expect(mail?.subject).toContain(String(order.number));
    expect(mail?.html).toContain(`/zamowienie/${order.accessToken}/opinia`);
    expect(mail?.html).toContain(mailboxWithdrawalPath(emailHmac(order.email)));
    expect(mail?.html).toContain("Uchwyt testowy");
    expect(await requestRow(order.id)).toMatchObject({ status: "SENT", attempts: 1 });
    await expect(requestReviews()).resolves.toEqual({ sent: 0, failed: 0 });
    expect(mailsTo(order.email)).toHaveLength(1);
  });

  it("sends one copy when two runs meet", async () => {
    const order = await delivered();
    await Promise.all([requestReviews(), requestReviews()]);
    expect(mailsTo(order.email)).toHaveLength(1);
  });

  it("waits a week and gives up after a month", async () => {
    const early = await delivered(6);
    const late = await delivered(31);
    await requestReviews();
    expect(mailsTo(early.email)).toHaveLength(0);
    expect(mailsTo(late.email)).toHaveLength(0);
  });

  it("leaves alone the orders from before reviews were switched on", async () => {
    await setReviews({ enabledSince: daysAgo(3), collectConsent: true });
    const old = await delivered(12);
    const fresh = await delivered(8);
    await requestReviews();
    expect(mailsTo(old.email)).toHaveLength(0);
    expect(mailsTo(fresh.email)).toHaveLength(1);
  });

  it.each<[string, (id: string) => Promise<unknown>]>([
    ["reviews are off", () => switchOff()],
    [
      "the customer never agreed",
      (id) => db.order.update({ where: { id }, data: { reviewEmailAgreedAt: null } }),
    ],
    [
      "the order is refunded",
      (id) => db.order.update({ where: { id }, data: { status: OrderStatus.REFUNDED } }),
    ],
    [
      "its personal data is gone",
      (id) => db.order.update({ where: { id }, data: { anonymizedAt: new Date() } }),
    ],
    [
      "a complaint is open",
      (id) => db.returnRequest.create({ data: { orderId: id, type: "COMPLAINT", items: [] } }),
    ],
    [
      "everything was returned",
      async (id) => {
        const item = await db.orderItem.findFirstOrThrow({ where: { orderId: id } });
        await db.returnRequest.create({
          data: {
            orderId: id,
            type: "WITHDRAWAL",
            status: "REFUNDED",
            items: [{ orderItemId: item.id, quantity: item.quantity }],
          },
        });
      },
    ],
    [
      "every product has a review",
      (id) => saveReviews(id, { authorName: "Jan", reviews: [{ productId, ...five }] }),
    ],
    [
      "the link to the order has expired",
      (id) => db.order.update({ where: { id }, data: { accessTokenExpiresAt: daysAgo(1) } }),
    ],
  ])("asks nobody when %s", async (_, change) => {
    const order = await delivered();
    await change(order.id);
    await expect(requestReviews()).resolves.toEqual({ sent: 0, failed: 0 });
    expect(await requestRow(order.id)).toBeNull();
  });

  it("names only the products that were kept, are in the shop and have no review", async () => {
    const order = await delivered();
    await db.orderItem.create({
      data: {
        orderId: order.id,
        productId: otherProductId,
        name: "Podstawka testowa",
        sku: "OTHER",
        unitGross: 1000,
        regularUnitGross: 1000,
        vatRate: 23,
        quantity: 1,
        lineTotalGross: 1000,
        dispatchDays: 2,
      },
    });
    await saveReviews(order.id, { authorName: "Jan", reviews: [{ productId, ...five }] });
    await requestReviews();
    const [mail] = mailsTo(order.email);
    expect(mail?.html).toContain("Podstawka testowa");
    expect(mail?.html).not.toContain("Uchwyt testowy");
  });

  it("tries again after a failure, by itself and never through the common retry job", async () => {
    const order = await delivered();
    vi.spyOn(mailer, "send").mockRejectedValueOnce(new Error(`refused ${order.email}`));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(requestReviews()).resolves.toEqual({ sent: 0, failed: 1 });
    expect(JSON.stringify(log.mock.calls)).not.toContain(order.email);
    log.mockRestore();
    const row = await requestRow(order.id);
    // Not one of the states a version from before this e-mail looks at.
    expect(row).toMatchObject({ status: "WAITING", attempts: 1, lastError: "Error" });

    const later = new Date(Date.now() + 60 * 60 * 1000);
    await retryNotifications(later);
    expect(mailsTo(order.email)).toHaveLength(0);
    await expect(requestReviews(later)).resolves.toEqual({ sent: 1, failed: 0 });
    expect(mailsTo(order.email)).toHaveLength(1);
  });

  it("stops after six attempts", async () => {
    const order = await delivered();
    vi.spyOn(mailer, "send").mockRejectedValue(new Error("down"));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (let run = 0; run < 8; run += 1) {
      await requestReviews(new Date(Date.now() + run * 60 * 60 * 1000));
    }
    log.mockRestore();
    expect((await requestRow(order.id))?.attempts).toBe(6);
  });
});

describe("withdrawing the consent", () => {
  it("ends the wish for all orders of the customer and keeps the evidence", async () => {
    const email = `klient.${randomUUID()}@${buyer.domain}`;
    const first = await delivered(8, email);
    const second = await delivered(8, email);
    const stranger = await delivered();
    const token = tokenOf(mailboxWithdrawalPath(emailHmac(email)));
    await expect(withdrawReviewRequestAction(token)).resolves.toEqual({ ok: true });
    await expect(withdrawReviewRequestAction(token)).resolves.toEqual({ ok: true });
    for (const { id } of [first, second]) {
      const history = await db.consent.findMany({
        where: { orderId: id, type: ConsentType.REVIEW_REQUEST },
        orderBy: { createdAt: "asc" },
      });
      expect(history.map(({ granted }) => granted)).toEqual([true, false]);
    }
    await requestReviews();
    expect(mailsTo(email)).toHaveLength(0);
    expect(mailsTo(stranger.email)).toHaveLength(1);
  });

  it("reaches one order from its page, because the address in it may be somebody else's", async () => {
    const email = `cudzy.${randomUUID()}@${buyer.domain}`;
    const own = await delivered(8, email);
    const foreign = await delivered(8, email);
    const link = (await loadReviewLinks([foreign.id])).get(foreign.id)?.withdrawalPath ?? "";
    await expect(withdrawReviewRequestAction(tokenOf(link))).resolves.toEqual({ ok: true });
    const agreed = (id: string) =>
      db.order.findUniqueOrThrow({ where: { id }, select: { reviewEmailAgreedAt: true } });
    expect((await agreed(foreign.id)).reviewEmailAgreedAt).toBeNull();
    expect((await agreed(own.id)).reviewEmailAgreedAt).not.toBeNull();
  });

  it("does nothing any more once the address of the order was corrected", async () => {
    const order = await delivered();
    const old = { id: order.id, emailHmac: emailHmac(order.email) };
    const email = `poprawiony.${randomUUID()}@${buyer.domain}`;
    await db.order.update({
      where: { id: order.id },
      data: { email, emailHmac: emailHmac(email) },
    });
    for (const path of [mailboxWithdrawalPath(old.emailHmac), orderWithdrawalPath(old)]) {
      await withdrawReviewRequestAction(tokenOf(path));
    }
    const { reviewEmailAgreedAt } = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(reviewEmailAgreedAt).not.toBeNull();
  });

  it("refuses a link the shop did not make, and an id", async () => {
    const order = await delivered();
    for (const token of ["abc", order.id, "", null]) {
      await expect(withdrawReviewRequestAction(token)).resolves.toEqual({
        ok: false,
        error: "invalid_token",
      });
    }
  });
});

describe("writing a review", () => {
  const input = (id = productId) => ({
    authorName: "Jan",
    reviews: [{ productId: id, rating: 2, body: "Taki sobie" }],
  });

  it("works with the token of the order, once per product", async () => {
    const order = await delivered();
    const target = { kind: "guest", token: order.accessToken } as const;
    expect(await loadReviewForm(order.id)).toMatchObject({
      authorName: "Jan",
      items: [{ productId, review: null }],
    });
    await expect(submitReviewsAction(target, input())).resolves.toEqual({ ok: true, count: 1 });
    await expect(submitReviewsAction(target, input())).resolves.toEqual({
      ok: false,
      error: "already_reviewed",
    });
    expect(await db.review.findMany({ where: { orderId: order.id } })).toMatchObject([
      { status: "PENDING", rating: 2, authorName: "Jan", userId: null },
    ]);
    expect((await loadReviewLinks([order.id])).get(order.id)?.review).toBe("view");
  });

  it("saves one review when the button is pressed twice", async () => {
    const order = await delivered();
    const target = { kind: "guest", token: order.accessToken } as const;
    await Promise.all([submitReviewsAction(target, input()), submitReviewsAction(target, input())]);
    expect(await db.review.count({ where: { orderId: order.id } })).toBe(1);
  });

  it("refuses a product of another order, a wrong token and the id of an order", async () => {
    const order = await delivered();
    const target = { kind: "guest", token: order.accessToken } as const;
    await expect(submitReviewsAction(target, input(otherProductId))).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    for (const token of [order.id, "x".repeat(43)]) {
      await expect(submitReviewsAction({ kind: "guest", token }, input())).resolves.toEqual({
        ok: false,
        error: "not_found",
      });
    }
    expect(await db.review.count({ where: { orderId: order.id } })).toBe(0);
  });

  it("lets a signed-in customer review only their own orders", async () => {
    const own = await delivered(8, undefined, customer.userId);
    const foreign = await delivered();
    actAs(customer.cookie);
    const target = (orderNumber: number) => ({ kind: "account", orderNumber }) as const;
    await expect(submitReviewsAction(target(foreign.number), input())).resolves.toEqual({
      ok: false,
      error: "not_found",
    });
    await expect(submitReviewsAction(target(own.number), input())).resolves.toMatchObject({
      ok: true,
    });
    actAs();
    await expect(submitReviewsAction(target(own.number), input())).resolves.toEqual({
      ok: false,
      error: "unauthorized",
    });
    const { orders } = await listAccountOrders(customer.userId, 1);
    expect(orders[0]?.reviewLinks?.review).toBe("view");
  });

  it.each<[string, (id: string) => Promise<unknown>]>([
    ["while reviews are off", () => switchOff()],
    [
      "before the delivery",
      (id) => db.order.update({ where: { id }, data: { status: OrderStatus.SHIPPED } }),
    ],
    [
      "without personal data",
      (id) => db.order.update({ where: { id }, data: { anonymizedAt: new Date() } }),
    ],
  ])("is closed %s", async (_, change) => {
    const order = await delivered();
    await change(order.id);
    expect(await loadReviewForm(order.id)).toBeNull();
    await expect(
      submitReviewsAction({ kind: "guest", token: order.accessToken }, input()),
    ).resolves.toEqual({ ok: false, error: "reviews_closed" });
    expect((await loadReviewLinks([order.id])).get(order.id)?.review).toBeNull();
  });

  it("stays open to a customer who gave the goods back", async () => {
    const order = await delivered();
    await db.order.update({ where: { id: order.id }, data: { status: OrderStatus.REFUNDED } });
    expect(await loadReviewForm(order.id)).not.toBeNull();
  });

  it("has a limit per order link", async () => {
    const order = await delivered();
    const target = { kind: "guest", token: order.accessToken } as const;
    let last: unknown;
    for (let attempt = 0; attempt < 21; attempt += 1) last = await submitReviewsAction(target, {});
    expect(last).toEqual({ ok: false, error: "rate_limited" });
  });
});

describe("the panel", () => {
  it("publishes, takes down with a reason and publishes again", async () => {
    const { id: reviewId } = await review();
    actAs(admin.cookie);
    expect(await fetchProductReviews(productId)).toBeNull();

    const waiting = await seen(reviewId);
    await expect(publishReview(waiting)).resolves.toMatchObject({ ok: true });
    expect(cache.updateTag).toHaveBeenCalledWith(catalogTag);
    expect(await fetchProductReviews(productId)).toMatchObject({ average: 5, count: 1 });
    // The page of another tab still shows it as waiting.
    await expect(rejectReview({ ...waiting, reason: "spam" })).resolves.toEqual({
      ok: false,
      error: "review_changed",
    });

    const published = await db.review.findUniqueOrThrow({ where: { id: reviewId } });
    await expect(
      rejectReview({ ...(await seen(reviewId)), reason: "customer_request" }),
    ).resolves.toMatchObject({ ok: true });
    expect(await fetchProductReviews(productId)).toBeNull();
    expect(await db.review.findUniqueOrThrow({ where: { id: reviewId } })).toMatchObject({
      status: "REJECTED",
      rejectionReason: "customer_request",
      publishedAt: published.publishedAt,
    });
    const rejected = await seen(reviewId);
    await expect(publishReview(rejected)).resolves.toMatchObject({ ok: true });
    await rejectReview({ ...(await seen(reviewId)), reason: "customer_request" });
    // Rejected again, so the status alone would let the old page publish it.
    await expect(publishReview(rejected)).resolves.toEqual({ ok: false, error: "review_changed" });
    const audit = await db.auditLog.findMany({ where: { entityId: reviewId } });
    expect(audit).toHaveLength(4);
    expect(JSON.stringify(audit)).not.toMatch(/Trzyma|Jan/);
  });

  it("rejects only with one of the reasons, and a low rating is none", async () => {
    const { id: reviewId } = await review();
    actAs(admin.cookie);
    for (const reason of [undefined, "", "low_rating"]) {
      await expect(rejectReview({ ...(await seen(reviewId)), reason })).resolves.toEqual({
        ok: false,
        error: "invalid_input",
      });
    }
  });

  it("is closed to everyone but an admin", async () => {
    const { id: reviewId } = await review();
    for (const cookie of [undefined, customer.cookie]) {
      actAs(cookie);
      const waiting = await seen(reviewId);
      await expect(publishReview(waiting)).resolves.toMatchObject({ error: "unauthorized" });
      await expect(rejectReview({ ...waiting, reason: "spam" })).resolves.toMatchObject({
        error: "unauthorized",
      });
      await expect(
        updateReviewsSettings({ version: "x", reviews: { enabled: true, collectConsent: true } }),
      ).resolves.toMatchObject({ error: "unauthorized" });
    }
  });

  it("lists the longest waiting first, before the decided ones", async () => {
    const approved = await review("APPROVED");
    const newer = await review();
    const older = await review();
    await db.review.update({ where: { id: older.id }, data: { createdAt: daysAgo(3) } });
    const { reviews } = await listAdminReviews({ page: 1 });
    const ours = reviews
      .map(({ id }) => id)
      .filter((id) => [approved.id, newer.id, older.id].includes(id));
    expect(ours).toEqual([older.id, newer.id, approved.id]);
  });

  it("keeps the moment of the switch while reviews stay on", async () => {
    const save = async (enabled: boolean, collectConsent: boolean) => {
      const { getReviewsForm } = await import("@/lib/admin/reviews");
      const { version } = await getReviewsForm();
      await expect(
        updateReviewsSettings({ version, reviews: { enabled, collectConsent } }),
      ).resolves.toMatchObject({ ok: true });
      const row = await db.storeSetting.findUniqueOrThrow({ where: { key: reviewsKey } });
      return (row.value as { enabledSince: string | null }).enabledSince;
    };
    await db.storeSetting.deleteMany({ where: { key: reviewsKey } });
    actAs(admin.cookie);
    expect(await save(false, true)).toBeNull();
    const since = await save(true, true);
    expect(since).not.toBeNull();
    expect(await save(true, false)).toBe(since);
    expect(await save(false, false)).toBeNull();
    expect(cache.updateTag).toHaveBeenCalledWith(catalogTag);
  });
});

describe("the product page", () => {
  it("counts approved reviews alone, and shows none while reviews are off", async () => {
    await review("APPROVED");
    const second = await review("APPROVED");
    await db.review.update({ where: { id: second.id }, data: { rating: 2 } });
    await review("REJECTED");
    await review();
    expect(await fetchProductReviews(productId)).toMatchObject({ average: 3.5, count: 2 });
    await switchOff();
    expect(await fetchProductReviews(productId)).toBeNull();
  });
});

describe("personal data", () => {
  it("is in the export of the customer and on the page of the panel", async () => {
    const { order } = await review("APPROVED");
    const file = await buildGuestExport(emailHmac(order.email));
    expect(file.orders[0]?.reviews).toMatchObject([
      { authorName: "Jan", rating: 5, body: five.body, product: { name: "Uchwyt testowy" } },
    ]);
    expect(file.consents.map(({ type }) => type)).toContain("REVIEW_REQUEST");
    const shown = await getAdminCustomer({ kind: "guest", orderNumber: order.number });
    expect(shown?.consents.map(({ type }) => type)).toContain("REVIEW_REQUEST");
  });

  it("goes with the customer: a published review stays without the name, others are deleted", async () => {
    const published = await review("APPROVED");
    const waiting = await review();
    const rejected = await review("REJECTED");
    for (const { order } of [published, waiting, rejected]) {
      await db.$transaction((tx) => eraseGuest(tx, emailHmac(order.email)));
    }
    expect(await db.review.findUnique({ where: { id: published.id } })).toMatchObject({
      authorName: "",
      userId: null,
      rating: 5,
      body: five.body,
    });
    expect(await db.review.findUnique({ where: { id: waiting.id } })).toBeNull();
    expect(await db.review.findUnique({ where: { id: rejected.id } })).toBeNull();
    const order = await db.order.findUniqueOrThrow({ where: { id: published.order.id } });
    expect(order.reviewEmailAgreedAt).toBeNull();
    expect((await fetchProductReviews(productId))?.reviews[0]?.authorName).toBe("");
  });

  it("goes with an account too", async () => {
    const userId = await buyer.customer();
    const order = await delivered(8, undefined, userId);
    await saveReviews(order.id, { authorName: "Jan", reviews: [{ productId, ...five }] });
    await db.review.updateMany({ where: { orderId: order.id }, data: { status: "APPROVED" } });
    await db.$transaction((tx) => eraseAccount(tx, userId));
    expect(await db.review.findFirst({ where: { orderId: order.id } })).toMatchObject({
      authorName: "",
      userId: null,
    });
  });

  it("is cleaned up by the retention job", async () => {
    const old = await review("REJECTED");
    await db.review.update({ where: { id: old.id }, data: { moderatedAt: daysAgo(400) } });
    const recent = await review("REJECTED");
    // Erased by an earlier version of the shop, which knew nothing about reviews.
    const left = await review("APPROVED");
    await db.order.update({ where: { id: left.order.id }, data: { anonymizedAt: new Date() } });
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const response = await cronPost(
      new Request("http://localhost/api/cron/retention", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
      { params: Promise.resolve({ job: "retention" }) },
    );
    const { reviews } = await response.json();
    // The name is gone from the cached product page at once.
    expect(cache.revalidateTag).toHaveBeenCalledWith(catalogTag, { expire: 0 });
    expect(reviews).toBeGreaterThanOrEqual(2);
    expect(await db.review.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await db.review.findUnique({ where: { id: recent.id } })).not.toBeNull();
    expect((await db.review.findUniqueOrThrow({ where: { id: left.id } })).authorName).toBe("");
  });
});
