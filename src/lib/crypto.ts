import { createHmac } from "node:crypto";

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
