import { isSafeNextPath } from "@/lib/auth/session-rules";

type SearchParams = Record<string, string | string[] | undefined>;

export function firstParam(params: SearchParams, name: string): string | undefined {
  const value = params[name];
  return Array.isArray(value) ? value[0] : value;
}

// The return address after sign-in: a local path only, never another site.
export function nextPathFrom(params: SearchParams, fallback = "/konto"): string {
  const next = firstParam(params, "next");
  return isSafeNextPath(next) ? next : fallback;
}
