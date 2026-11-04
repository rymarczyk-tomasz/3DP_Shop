import { beforeAll, describe, expect, it } from "vitest";
import {
  createOAuthState,
  oauthStateTtlMs,
  verifyOAuthState,
} from "@/lib/integrations/oauth-state";

beforeAll(() => {
  process.env.ENCRYPTION_KEY = "unit-test-encryption-key-at-least-32-chars";
});

describe("OAuth state", () => {
  const now = new Date("2026-11-03T12:00:00Z");

  it("verifies a fresh state for the same provider", () => {
    expect(verifyOAuthState("furgonetka", createOAuthState("furgonetka", now), now)).toBe(true);
  });

  it("rejects an expired state", () => {
    const state = createOAuthState("furgonetka", now);
    const later = new Date(now.getTime() + oauthStateTtlMs + 1);
    expect(verifyOAuthState("furgonetka", state, later)).toBe(false);
  });

  it("rejects a state signed for another provider", () => {
    expect(verifyOAuthState("furgonetka", createOAuthState("allegro", now), now)).toBe(false);
  });

  it("rejects a state with a changed expiry or garbage", () => {
    const [, nonce, mac] = createOAuthState("furgonetka", now).split(".");
    const extended = `${now.getTime() + 10 * oauthStateTtlMs}.${nonce}.${mac}`;
    expect(verifyOAuthState("furgonetka", extended, now)).toBe(false);
    expect(verifyOAuthState("furgonetka", "", now)).toBe(false);
    expect(verifyOAuthState("furgonetka", "a.b.c.d", now)).toBe(false);
  });

  it("rejects a state made under another ENCRYPTION_KEY", () => {
    const state = createOAuthState("furgonetka", now);
    const original = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = "another-unit-test-key-at-least-32-chars!";
    try {
      expect(verifyOAuthState("furgonetka", state, now)).toBe(false);
    } finally {
      process.env.ENCRYPTION_KEY = original;
    }
  });
});
