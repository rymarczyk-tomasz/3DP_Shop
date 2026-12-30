import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultAuthorName } from "@/lib/reviews/limits";
import {
  mailboxWithdrawalPath,
  orderWithdrawalPath,
  readWithdrawalToken,
} from "@/lib/reviews/links";
import { isRequestDue, keptProductIds } from "@/lib/reviews/rules";
import { reviewFormSchema, reviewsSchema } from "@/lib/validation/reviews";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2027-02-01T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * day);

describe("isRequestDue", () => {
  const longOn = daysAgo(100);
  it.each([
    [6.9, false],
    [7, true],
    [30, true],
    [30.1, false],
  ])("after %s days: %s", (days, due) => {
    expect(isRequestDue(daysAgo(days), longOn, now)).toBe(due);
  });

  it("skips an order whose week ended before reviews were switched on", () => {
    expect(isRequestDue(daysAgo(10), daysAgo(2), now)).toBe(false);
    expect(isRequestDue(daysAgo(8), daysAgo(2), now)).toBe(true);
  });
});

describe("keptProductIds", () => {
  const items = [
    { id: "a", productId: "holder", quantity: 2 },
    { id: "b", productId: "stand", quantity: 1 },
    { id: "c", productId: null, quantity: 1 },
  ];
  const returned = (
    status: "NEW" | "REFUNDED" | "REJECTED",
    orderItemId: string,
    quantity = 1,
  ) => ({
    status,
    items: [{ orderItemId, quantity }],
  });

  it("leaves out only what was given back in full", () => {
    expect(keptProductIds(items, [], [])).toEqual(["holder", "stand"]);
    expect(
      keptProductIds(items, [returned("REFUNDED", "a"), returned("REFUNDED", "b")], []),
    ).toEqual(["holder"]);
    expect(
      keptProductIds(items, [returned("REFUNDED", "a"), returned("REFUNDED", "a")], []),
    ).toEqual(["stand"]);
    expect(keptProductIds(items, [returned("REJECTED", "b")], [])).toEqual(["holder", "stand"]);
  });

  it("counts the pieces of a return and of its refund once", () => {
    const refund = {
      status: "SUCCEEDED" as const,
      items: [{ orderItemId: "a", quantity: 1, amountGross: 100 }],
    };
    expect(keptProductIds(items, [returned("REFUNDED", "a")], [refund])).toContain("holder");
  });
});

describe("the name under a review", () => {
  it.each([
    ["Jan Kowalski", "Jan"],
    ["  Anna-Maria  Nowak", "Anna-Maria"],
    ["jan@example.com", ""],
    ["600100200", ""],
    ["", ""],
  ])("suggests for %j the first name alone", (name, expected) => {
    expect(defaultAuthorName(name)).toBe(expected);
  });
});

describe("reviewsSchema", () => {
  const parse = (review: object, authorName = "Jan") =>
    reviewsSchema.safeParse({ authorName, reviews: [{ productId: "p", ...review }] });

  it("keeps plain text and drops what nobody sees", () => {
    const parsed = parse({ rating: 1, body: " <b>Słaby</b>\r\nuchwyt\u202e\u0000 " });
    expect(parsed.data?.reviews[0]).toEqual({
      productId: "p",
      rating: 1,
      body: "<b>Słaby</b>\nuchwyt",
    });
    expect(parse({ rating: 5, body: "  " }).data?.reviews[0]?.body).toBeNull();
  });

  it.each([0, 6, 4.5, "5", null])("refuses the rating %j", (rating) => {
    expect(parse({ rating, body: "" }).success).toBe(false);
  });

  it.each(["", "jan@example.com", "600 100 200", "a".repeat(41), "<b>"])(
    "refuses the name %j",
    (name) => expect(parse({ rating: 5, body: "" }, name).success).toBe(false),
  );

  it("refuses a text that is too long and a product given twice", () => {
    expect(parse({ rating: 5, body: "a".repeat(2001) }).success).toBe(false);
    const review = { productId: "p", rating: 5, body: "" };
    expect(reviewsSchema.safeParse({ authorName: "Jan", reviews: [review, review] }).success).toBe(
      false,
    );
  });
});

describe("the form", () => {
  const issues = (reviews: { rating: number | null; body: string }[]) =>
    reviewFormSchema
      .safeParse({
        authorName: "Jan",
        reviews: reviews.map((r, i) => ({ productId: `${i}`, ...r })),
      })
      .error?.issues.map(({ path }) => path.join("."));

  it("needs one rating, and a rating with every text", () => {
    expect(issues([{ rating: null, body: "" }])).toEqual(["reviews.0.rating"]);
    expect(
      issues([
        { rating: 5, body: "" },
        { rating: null, body: "Fajny" },
      ]),
    ).toEqual(["reviews.1.rating"]);
    expect(
      issues([
        { rating: 5, body: "" },
        { rating: null, body: "" },
      ]),
    ).toBeUndefined();
  });
});

describe("the withdrawal link", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("opens only as it was made and does not show the order", () => {
    vi.stubEnv("ENCRYPTION_KEY", "unit-tests-only-encryption-key-value");
    const order = { id: "order-1", emailHmac: "pseudonym" };
    const path = orderWithdrawalPath(order);
    const token = path.split("/").at(-1)!;
    expect(path).not.toContain("order-1");
    expect(readWithdrawalToken(token)).toEqual({ emailHmac: "pseudonym", orderId: "order-1" });
    const fromMail = mailboxWithdrawalPath("pseudonym").split("/").at(-1)!;
    expect(readWithdrawalToken(fromMail)).toEqual({ emailHmac: "pseudonym", orderId: undefined });
    expect(readWithdrawalToken(`${token}x`)).toBeNull();
    expect(readWithdrawalToken("abc")).toBeNull();
  });
});
