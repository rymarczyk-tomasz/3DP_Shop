import { isSafeNextPath } from "@/lib/auth/session-rules";
import { firstValue, type SearchParams } from "@/lib/search-params";

export function firstParam(params: SearchParams, name: string): string | undefined {
  return firstValue(params[name]);
}

// The return address after sign-in: a local path only, never another site.
export function nextPathFrom(params: SearchParams, fallback = "/konto"): string {
  const next = firstParam(params, "next");
  return isSafeNextPath(next) ? next : fallback;
}
