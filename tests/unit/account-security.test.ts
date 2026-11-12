import { describe, expect, it } from "vitest";
import { isDeletionToken } from "@/lib/account/deletion-token";
import { readChangeEmailToken, verifyEmailSucceeded } from "@/lib/auth/email-change-token";
import { NotificationKind } from "@/generated/prisma/enums";
import { orderNotificationKey, returnNotificationKey } from "@/lib/notifications/keys";
import { anonymizedOrderEmail, isAnonymizedEmail } from "@/lib/orders/anonymize";

function redirect(location: string) {
  return Object.assign(new Error("redirect"), {
    status: "FOUND",
    headers: new Headers({ location }),
  });
}

describe("verifyEmailSucceeded", () => {
  it("accepts a plain result and a redirect without an error", () => {
    expect(verifyEmailSucceeded({ status: true })).toBe(true);
    expect(verifyEmailSucceeded(redirect("/konto/ustawienia"))).toBe(true);
  });

  it("rejects an error redirect and any other error", () => {
    expect(verifyEmailSucceeded(redirect("/konto/ustawienia?error=INVALID_TOKEN"))).toBe(false);
    expect(verifyEmailSucceeded(new Error("boom"))).toBe(false);
    expect(verifyEmailSucceeded(Object.assign(new Error("x"), { status: "UNAUTHORIZED" }))).toBe(
      false,
    );
  });
});

describe("readChangeEmailToken", () => {
  it("reads the claims of a token and ignores garbage", () => {
    const payload = Buffer.from(
      JSON.stringify({ email: "a@example.com", updateTo: "b@example.com", requestType: "x" }),
    ).toString("base64url");
    expect(readChangeEmailToken(`h.${payload}.s`)).toEqual({
      email: "a@example.com",
      updateTo: "b@example.com",
      requestType: "x",
    });
    expect(readChangeEmailToken("nonsense")).toBeNull();
    expect(readChangeEmailToken(undefined)).toBeNull();
    expect(readChangeEmailToken("a.%%%.c")).toBeNull();
  });
});

describe("anonymised order e-mail", () => {
  it("is unique per order and can never receive mail", () => {
    expect(anonymizedOrderEmail("o1")).toBe("deleted-o1@anonymized.invalid");
    expect(anonymizedOrderEmail("o1")).not.toBe(anonymizedOrderEmail("o2"));
    expect(isAnonymizedEmail(anonymizedOrderEmail("o1"))).toBe(true);
    expect(isAnonymizedEmail(" Someone@Example.INVALID ")).toBe(true);
    expect(isAnonymizedEmail("klient@example.com")).toBe(false);
  });
});

describe("notification keys", () => {
  it("differ by kind and by subject", () => {
    const keys = [
      orderNotificationKey(NotificationKind.ORDER_PAID, "x"),
      orderNotificationKey(NotificationKind.ORDER_PLACED, "x"),
      returnNotificationKey(NotificationKind.RETURN_RECEIVED, "x"),
      returnNotificationKey(NotificationKind.RETURN_RECEIVED, "y"),
    ];
    expect(keys[0]).toBe("ORDER_PAID:order:x");
    expect(keys[2]).toBe("RETURN_RECEIVED:return:x");
    expect(new Set(keys).size).toBe(4);
  });
});

describe("isDeletionToken", () => {
  it("accepts only the 43-character base64url form", () => {
    expect(isDeletionToken("A".repeat(43))).toBe(true);
    expect(isDeletionToken("A".repeat(42))).toBe(false);
    expect(isDeletionToken(`${"A".repeat(42)}/`)).toBe(false);
    expect(isDeletionToken(undefined)).toBe(false);
  });
});
