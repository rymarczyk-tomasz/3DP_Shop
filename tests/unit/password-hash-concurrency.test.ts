import { describe, expect, it, vi } from "vitest";

// The native hash is replaced by a slow stand-in that records how many run at the same time.
const native = vi.hoisted(() => ({ active: 0, peak: 0 }));
vi.mock("@node-rs/argon2", () => ({
  hash: async () => {
    native.active += 1;
    native.peak = Math.max(native.peak, native.active);
    await new Promise((resolve) => setTimeout(resolve, 20));
    native.active -= 1;
    return "$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA";
  },
  verify: async () => true,
  parseOptions: () => ({ memoryCost: 19456, timeCost: 2, parallelism: 1 }),
}));

const { hashPassword, hashesInFlight, maxConcurrentHashes, verifyPassword } =
  await import("@/lib/auth/password-hash");

describe("password hashing concurrency", () => {
  it("runs at most 4 hashes at once and finishes every queued one", async () => {
    const results = await Promise.all([
      ...Array.from({ length: 12 }, () => hashPassword("burst-password-1")),
      ...Array.from({ length: 6 }, () =>
        verifyPassword({ hash: "$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA", password: "x" }),
      ),
    ]);
    expect(maxConcurrentHashes).toBe(4);
    expect(native.peak).toBeLessThanOrEqual(4);
    expect(native.peak).toBeGreaterThan(1);
    expect(results).toHaveLength(18);
    expect(hashesInFlight()).toBe(0);
  });
});
