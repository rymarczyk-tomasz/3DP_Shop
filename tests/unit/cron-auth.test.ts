import { describe, expect, it } from "vitest";
import { isCronRequestAuthorized } from "@/lib/cron/auth";

const secret = "unit-test-cron-secret-value";

describe("isCronRequestAuthorized", () => {
  it("accepts the bearer secret", () => {
    expect(isCronRequestAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  });

  it.each([null, "", secret, `Basic ${secret}`, `Bearer ${secret}x`, "Bearer "])(
    "rejects %j",
    (authorization) => {
      expect(isCronRequestAuthorized(authorization, secret)).toBe(false);
    },
  );

  it("locks every job when the secret is missing or too short", () => {
    expect(isCronRequestAuthorized("Bearer ", "")).toBe(false);
    expect(isCronRequestAuthorized("Bearer short", "short")).toBe(false);
    expect(isCronRequestAuthorized("Bearer x", undefined)).toBe(false);
  });
});
