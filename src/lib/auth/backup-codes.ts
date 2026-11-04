import { purposeHmac } from "@/lib/crypto";

// Two-factor backup codes are stored only as keyed hashes (docs/SECURITY.md, section 2). The
// Better Auth plugin keeps a JSON list and removes a code once it is used; our storeBackupCodes
// "encrypt" turns the codes into hashes, and a before hook hashes the typed code, so the
// plugin compares hash with hash and every code works once.

export function hashBackupCode(code: string): string {
  return purposeHmac("2fa-backup-code", code.trim());
}

export async function hashBackupCodeList(json: string): Promise<string> {
  const codes = JSON.parse(json) as unknown;
  if (!Array.isArray(codes) || !codes.every((code) => typeof code === "string")) {
    throw new Error("Unexpected backup code list");
  }
  return JSON.stringify(codes.map(hashBackupCode));
}

// The stored list is already hashed; the plugin gets it back as it is.
export async function readStoredBackupCodes(stored: string): Promise<string> {
  return stored;
}
