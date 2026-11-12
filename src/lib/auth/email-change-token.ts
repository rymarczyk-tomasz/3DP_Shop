// Pure helpers for the e-mail change hook (src/lib/auth/index.ts); no database access.

type ChangeToken = { email: string; updateTo?: string; requestType?: string };

// Reads the payload of a verify-email token. Called only after Better Auth has verified the
// signature and answered with success, so the claims are trusted at that point.
export function readChangeEmailToken(token: unknown): ChangeToken | null {
  if (typeof token !== "string") return null;
  const payload = token.split(".")[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ChangeToken;
    return typeof claims.email === "string" ? claims : null;
  } catch {
    return null;
  }
}

// Whether /verify-email went through. Better Auth ends it with a redirect to the callback URL,
// which reaches the hook as a "FOUND" error; a failure redirects too, with ?error=… added.
export function verifyEmailSucceeded(returned: unknown): boolean {
  if (!(returned instanceof Error)) return true;
  const { status, headers } = returned as Error & { status?: unknown; headers?: unknown };
  if (status !== "FOUND" || !(headers instanceof Headers)) return false;
  const location = headers.get("location");
  if (!location) return false;
  try {
    return !new URL(location, "http://local").searchParams.has("error");
  } catch {
    return false;
  }
}
