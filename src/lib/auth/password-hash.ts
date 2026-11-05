import { scrypt, timingSafeEqual } from "node:crypto";
import {
  hash as argon2Hash,
  parseOptions,
  verify as argon2Verify,
  type Options,
} from "@node-rs/argon2";

// Password hashing (docs/SECURITY.md, section 2): argon2id with the OWASP Password Storage
// parameters, stored in PHC format ($argon2id$v=19$m=…,t=…,p=…$salt$hash), so the parameters
// can be raised later and old hashes recognised. Hashes made before stage 8a use Better Auth's
// scrypt ("salt:key"); they are still accepted and replaced at the next correct sign-in.

// algorithm 2 = Argon2id (a const enum in the package typings, unusable with isolatedModules).
export const argon2Params = {
  algorithm: 2 as Options["algorithm"],
  memoryCost: 19 * 1024, // KiB, i.e. 19 MiB
  timeCost: 2,
  parallelism: 1,
} satisfies Options;

// At most this many hashes run at once in one process, so a burst of sign-ins cannot take
// 19 MiB each without bound on a 4 GB VPS.
export const maxConcurrentHashes = 4;

class Semaphore {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly limit: number) {}

  get inFlight(): number {
    return this.active;
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    } else {
      this.active += 1;
    }
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      // The slot passes straight to the next task, so `active` stays the same.
      if (next) next();
      else this.active -= 1;
    }
  }
}

const hashing = new Semaphore(maxConcurrentHashes);

export function hashesInFlight(): number {
  return hashing.inFlight;
}

export function isArgon2idHash(stored: string): boolean {
  return stored.startsWith("$argon2id$");
}

export async function hashPassword(password: string): Promise<string> {
  return hashing.run(() => argon2Hash(password, argon2Params));
}

// Better Auth's pre-8a format: hex salt, ":", hex scrypt key (N=16384, r=16, p=1, 64 bytes,
// NFKC-normalised password). Compared in constant time.
const legacyScrypt = { N: 16384, r: 16, p: 1, keyLength: 64 };

function verifyLegacyScrypt(stored: string, password: string): Promise<boolean> {
  const [salt, key] = stored.split(":");
  if (!salt || !key || !/^[0-9a-f]+$/i.test(key)) return Promise.resolve(false);
  const expected = Buffer.from(key, "hex");
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      legacyScrypt.keyLength,
      {
        N: legacyScrypt.N,
        r: legacyScrypt.r,
        p: legacyScrypt.p,
        maxmem: 128 * legacyScrypt.N * legacyScrypt.r * 2,
      },
      (error, derived) => {
        if (error) reject(error);
        else resolve(derived.length === expected.length && timingSafeEqual(derived, expected));
      },
    );
  });
}

// argon2's own verify compares the result in constant time.
export async function verifyPassword({
  hash: stored,
  password,
}: {
  hash: string;
  password: string;
}) {
  return hashing.run(async () => {
    if (stored.startsWith("$argon2")) {
      try {
        return await argon2Verify(stored, password);
      } catch {
        return false;
      }
    }
    return verifyLegacyScrypt(stored, password);
  });
}

// True for a legacy scrypt hash, another argon2 variant, or weaker parameters than today's.
export function needsRehash(stored: string): boolean {
  if (!isArgon2idHash(stored)) return true;
  try {
    const params = parseOptions(stored);
    return (
      params.memoryCost < argon2Params.memoryCost ||
      params.timeCost < argon2Params.timeCost ||
      params.parallelism < argon2Params.parallelism
    );
  } catch {
    return true;
  }
}
