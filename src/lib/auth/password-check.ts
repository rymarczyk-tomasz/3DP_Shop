import { createHash } from "node:crypto";

// Have I Been Pwned "range" API with k-anonymity: only the first 5 characters of the password's
// SHA-1 leave the server (docs/SECURITY.md, section 2). Fail-open: when the service does not
// answer in time the password is accepted and the event is logged without any data.

export { passwordMaxLength, passwordMinLength } from "@/lib/auth/password-rules";

const rangeUrl = "https://api.pwnedpasswords.com/range/";
const timeoutMs = 3_000;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type PasswordCheck = "ok" | "compromised" | "unchecked";

export function sha1Parts(password: string): { prefix: string; suffix: string } {
  const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  return { prefix: hash.slice(0, 5), suffix: hash.slice(5) };
}

// The answer lists "SUFFIX:COUNT" lines; padding lines have a count of 0.
export function isSuffixListed(body: string, suffix: string): boolean {
  for (const line of body.split(/\r?\n/)) {
    const [lineSuffix, count] = line.trim().split(":");
    if (lineSuffix?.toUpperCase() === suffix && Number(count) > 0) {
      return true;
    }
  }
  return false;
}

export async function checkPasswordLeak(
  password: string,
  fetchFn: FetchLike = fetch,
): Promise<PasswordCheck> {
  const { prefix, suffix } = sha1Parts(password);
  try {
    const response = await fetchFn(`${rangeUrl}${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "3DP-Shop-password-check" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      console.warn(`Password leak check skipped: HTTP ${response.status}`);
      return "unchecked";
    }
    return isSuffixListed(await response.text(), suffix) ? "compromised" : "ok";
  } catch (error) {
    // The message names the failure (timeout, DNS), never the password or its hash.
    console.warn(
      "Password leak check skipped:",
      error instanceof Error ? error.name : "unknown error",
    );
    return "unchecked";
  }
}
