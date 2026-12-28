import { isSafeNextPath } from "@/lib/auth/session-rules";
import { firstValue, type SearchParams } from "@/lib/search-params";

// The return address after sign-in: a local path only, never another site.
export function nextPathFrom(params: SearchParams, fallback = "/konto"): string {
  const next = firstValue(params.next);
  return isSafeNextPath(next) ? next : fallback;
}
