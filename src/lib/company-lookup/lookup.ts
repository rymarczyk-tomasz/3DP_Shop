import { companyRegister } from "@/lib/company-lookup/registry";
import type { CompanyLookupError, FoundCompany } from "@/lib/company-lookup/types";
import { consumeRateLimit } from "@/lib/rate-limit";
import { warsawDayKey } from "@/lib/warsaw-day";

const dayMs = 24 * 60 * 60 * 1000;
// The register blocks the address of the server until midnight after 100 searches.
const searchesPerDay = { limit: 90, windowMs: dayMs };

// Answers of the last day, unknown companies too, so repeated clicks do not use up the searches.
// In memory only, and dropped after a day: a NIP of a sole trader is personal data.
const maxCached = 500;
const cache = new Map<string, Promise<FoundCompany | null>>();

// After a failure nobody is asked for a moment, so an outage does not use up the day.
const pauseMs = 60 * 1000;
let pausedUntil = 0;

export function clearCompanyCache(): void {
  cache.clear();
  pausedUntil = 0;
}

async function search(nip: string, now: Date): Promise<FoundCompany | null> {
  const day = `company-lookup:day:${warsawDayKey(now)}`;
  if (!(await consumeRateLimit(day, searchesPerDay, now)).allowed) throw new DailyLimitError();
  return companyRegister()(nip);
}

class DailyLimitError extends Error {
  override name = "DailyLimitError";
}

function remember(nip: string, found: Promise<FoundCompany | null>): void {
  const [oldest] = cache.keys();
  if (cache.size >= maxCached && oldest !== undefined) cache.delete(oldest);
  cache.set(nip, found);
  setTimeout(() => forget(nip, found), dayMs).unref();
}

function forget(nip: string, found: Promise<FoundCompany | null>): void {
  if (cache.get(nip) === found) cache.delete(nip);
}

// The NIP has to be checked before (nipSchema). Never throws: the form works without the answer.
export async function lookUpCompany(
  nip: string,
  now = new Date(),
): Promise<{ company: FoundCompany } | { error: CompanyLookupError }> {
  let found = cache.get(nip);
  if (!found) {
    if (now.getTime() < pausedUntil) return { error: "unavailable" };
    // Remembered before the answer, so two clicks at once share one search.
    found = search(nip, now);
    remember(nip, found);
  }
  try {
    const company = await found;
    return company ? { company } : { error: "not_found" };
  } catch (error) {
    forget(nip, found);
    pausedUntil = now.getTime() + pauseMs;
    // The class only: the address of the request holds the NIP.
    console.error("[company-lookup] no answer", error instanceof Error ? error.name : "unknown");
    return { error: "unavailable" };
  }
}
