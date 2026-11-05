import { hashPassword as betterAuthScrypt } from "better-auth/crypto";
import { hash as argon2Hash } from "@node-rs/argon2";
import { describe, expect, it } from "vitest";
import {
  argon2Params,
  hashPassword,
  isArgon2idHash,
  needsRehash,
  verifyPassword,
} from "@/lib/auth/password-hash";

describe("password hashing", () => {
  it("makes argon2id hashes in PHC format with the OWASP parameters", async () => {
    const stored = await hashPassword("Correct-horse-battery-1");
    expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[^$]+\$[^$]+$/);
    expect(argon2Params).toMatchObject({ memoryCost: 19456, timeCost: 2, parallelism: 1 });
    await expect(
      verifyPassword({ hash: stored, password: "Correct-horse-battery-1" }),
    ).resolves.toBe(true);
    await expect(
      verifyPassword({ hash: stored, password: "correct-horse-battery-1" }),
    ).resolves.toBe(false);
    expect(needsRehash(stored)).toBe(false);
  });

  it("salts every hash", async () => {
    const [first, second] = await Promise.all([
      hashPassword("same-password-1"),
      hashPassword("same-password-1"),
    ]);
    expect(first).not.toBe(second);
  });

  it("still accepts Better Auth's older scrypt hashes and marks them for an upgrade", async () => {
    const legacy = await betterAuthScrypt("Legacy-password-1");
    expect(isArgon2idHash(legacy)).toBe(false);
    await expect(verifyPassword({ hash: legacy, password: "Legacy-password-1" })).resolves.toBe(
      true,
    );
    await expect(verifyPassword({ hash: legacy, password: "Legacy-password-2" })).resolves.toBe(
      false,
    );
    expect(needsRehash(legacy)).toBe(true);
  });

  it("marks weaker argon2 parameters and other variants for an upgrade", async () => {
    const weaker = await argon2Hash("pw", { ...argon2Params, memoryCost: 4096 });
    const argon2i = await argon2Hash("pw", {
      ...argon2Params,
      algorithm: 1 as typeof argon2Params.algorithm,
    });
    expect(needsRehash(weaker)).toBe(true);
    expect(needsRehash(argon2i)).toBe(true);
  });

  it("rejects malformed hashes instead of throwing", async () => {
    await expect(verifyPassword({ hash: "nonsense", password: "x" })).resolves.toBe(false);
    await expect(verifyPassword({ hash: "$argon2id$broken", password: "x" })).resolves.toBe(false);
    expect(needsRehash("$argon2id$broken")).toBe(true);
  });
});
