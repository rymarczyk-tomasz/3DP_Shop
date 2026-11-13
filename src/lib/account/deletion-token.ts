// The shape of an account deletion token: 32 random bytes in base64url. No database access.
export function isDeletionToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}
