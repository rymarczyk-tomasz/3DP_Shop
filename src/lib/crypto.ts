import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const sealedPrefix = "v1";

function readKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length < 32) {
    throw new Error("ENCRYPTION_KEY must be set to at least 32 characters");
  }
  return key;
}

// Keyed hash for values we must compare but never store in plain form, such as IP addresses and
// guest e-mails (docs/SECURITY.md).
export function hmacSha256(value: string): string {
  return createHmac("sha256", readKey()).update(value).digest("hex");
}

// Keyed hash under a key derived for one purpose, so a value signed for one use (such as an
// OAuth state) never verifies as another.
export function purposeHmac(purpose: string, value: string): string {
  const key = Buffer.from(hkdfSync("sha256", readKey(), "", `3dp-shop:hmac:${purpose}`, 32));
  return createHmac("sha256", key).update(value).digest("base64url");
}

// A separate key for encryption, so the HMAC and the cipher never share key material.
function encryptionKey(): Buffer {
  return Buffer.from(hkdfSync("sha256", readKey(), "", "3dp-shop:aes-256-gcm", 32));
}

// AES-256-GCM. The result is "v1.<iv>.<auth tag>.<ciphertext>" in base64url.
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [sealedPrefix, iv, cipher.getAuthTag(), ciphertext]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

// Returns null for anything tampered with or sealed under another key.
export function decryptSecret(sealed: string): string | null {
  const [prefix, iv, authTag, ciphertext, ...rest] = sealed.split(".");
  if (prefix !== sealedPrefix || !iv || !authTag || ciphertext === undefined || rest.length > 0) {
    return null;
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(authTag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

// Constant-time comparison of two strings of any length. Hashing first gives both sides the
// same length, so the comparison leaks neither the content nor the length.
export function safeEqual(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}
