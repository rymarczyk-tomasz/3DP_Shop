import { companyRegister } from "@/lib/company-lookup/registry";
import type { CompanyLookupError, FoundCompany } from "@/lib/company-lookup/types";
import { consumeRateLimit } from "@/lib/rate-limit";
import { warsawDayKey } from "@/lib/warsaw-day";

const dayMs = 24 * 60 * 60 * 1000;
// The register blocks the address of the server until midnight after 100 searches.
const searchesPerDay = { limit: 90, windowMs: dayMs };

// Answers of the last day, unknown companies too, so repeated clicks do not use up the searches.
// In memory only: a NIP of a sole trader is personal data and has no business in the database.
const maxCached = 500;
const cache = new Map<string, { found: Promise<FoundCompany | null>; until: number }>();

export function clearCompanyCache(): void {
  cache.clear();
}

class DailyLimitError extends Error {}

async function search(nip: string, now: Date): Promise<FoundCompany | null> {
  const day = `company-lookup:day:${warsawDayKey(now)}`;
  if (!(await consumeRateLimit(day, searchesPerDay, now)).allowed) throw new DailyLimitError();
  return companyRegister()(nip);
}

// The NIP has to be checked before (nipSchema). Never throws: the form works without the answer.
export async function lookUpCompany(
  nip: string,
  now = new Date(),
): Promise<{ company: FoundCompany } | { error: CompanyLookupError }> {
  let entry = cache.get(nip);
  if (!entry || entry.until <= now.getTime()) {
    // Two clicks at once share one search.
    entry = { found: search(nip, now), until: now.getTime() + dayMs };
    cache.delete(nip);
    cache.set(nip, entry);
    const [oldest] = cache.keys();
    if (cache.size > maxCached && oldest !== undefined) cache.delete(oldest);
  }
  try {
    const company = await entry.found;
    return company ? { company } : { error: "not_found" };
  } catch (error) {
    if (cache.get(nip) === entry) cache.delete(nip);
    // The class only: the address of the request holds the NIP.
    console.error("[company-lookup] no answer", error instanceof Error ? error.name : "unknown");
    return { error: "unavailable" };
  }
}
